/**
 * Port of TapLedger Kotlin `BucketRebalanceCalculator.kt`.
 * Calculates proportional rebalancing of existing category allocations within a budget bucket
 * when a category is added/updated or a bucket is auto-aligned to the 50/30/20 split.
 * Ensures total bucket allocation matches the target limit without rounding drift.
 * Pinned categories (isPinned === true: Rent, EMI, fixed bills) are strictly protected.
 */
export function calculateBucketRebalance({
  targetBucketLimitPaise,
  targetCategoryAllocationPaise = 0,
  existingCategories = [],
  roundToRupees = true,
}) {
  if (targetBucketLimitPaise < 0) {
    throw new Error('Bucket limit cannot be negative');
  }
  if (targetCategoryAllocationPaise < 0) {
    throw new Error('Category allocation cannot be negative');
  }

  if (!existingCategories || existingCategories.length === 0) {
    return { adjustments: {}, success: true, errorMessage: null };
  }

  if (targetCategoryAllocationPaise > targetBucketLimitPaise) {
    const limitRupees = Math.floor(targetBucketLimitPaise / 100);
    const catRupees = Math.floor(targetCategoryAllocationPaise / 100);
    return {
      adjustments: {},
      success: false,
      errorMessage: `Category budget (₹${catRupees}) exceeds the entire bucket limit (₹${limitRupees}).`,
    };
  }

  const pinnedCategories = existingCategories.filter(c => Boolean(c.isPinned));
  const flexibleCategories = existingCategories.filter(c => !c.isPinned);

  const totalPinnedPaise = pinnedCategories.reduce(
    (sum, c) => sum + (c.currentAllocationPaise || 0),
    0,
  );
  const availableForFlexiblePaise =
    targetBucketLimitPaise - targetCategoryAllocationPaise - totalPinnedPaise;

  if (availableForFlexiblePaise < 0) {
    const pinnedRupees = Math.floor(totalPinnedPaise / 100);
    const catRupees = Math.floor(targetCategoryAllocationPaise / 100);
    const limitRupees = Math.floor(targetBucketLimitPaise / 100);
    return {
      adjustments: {},
      success: false,
      errorMessage: `Cannot auto-align: Fixed/pinned bills (₹${pinnedRupees}) and target budget (₹${catRupees}) exceed bucket limit (₹${limitRupees}).`,
    };
  }

  const pinnedAdjustments = {};
  for (const c of pinnedCategories) {
    pinnedAdjustments[c.categoryId] = c.currentAllocationPaise || 0;
  }

  if (flexibleCategories.length === 0) {
    return { adjustments: pinnedAdjustments, success: true, errorMessage: null };
  }

  const totalCommittedSpentPaise = flexibleCategories.reduce(
    (sum, c) => sum + Math.max(0, c.spentPaise || 0),
    0,
  );
  if (availableForFlexiblePaise < totalCommittedSpentPaise) {
    const spentRupees = Math.floor((totalCommittedSpentPaise + 99) / 100);
    const availRupees = Math.floor(availableForFlexiblePaise / 100);
    return {
      adjustments: {},
      success: false,
      errorMessage: `Cannot auto-align: flexible categories have already spent ₹${spentRupees}, exceeding available ₹${availRupees}.`,
    };
  }

  const unit = roundToRupees ? 100 : 1;
  const totalUnits = Math.floor(availableForFlexiblePaise / unit);

  const floorUnits = {};
  let totalFloorUnits = 0;
  for (const cat of flexibleCategories) {
    const floorPaise = Math.max(0, cat.spentPaise || 0);
    const units = Math.floor((floorPaise + (unit - 1)) / unit);
    floorUnits[cat.categoryId] = units;
    totalFloorUnits += units;
  }

  if (totalUnits < totalFloorUnits && roundToRupees) {
    return calculateBucketRebalance({
      targetBucketLimitPaise,
      targetCategoryAllocationPaise,
      existingCategories,
      roundToRupees: false,
    });
  }

  const flexibleUnitsToDistribute = Math.max(0, totalUnits - totalFloorUnits);

  const weights = {};
  let totalWeight = 0;
  for (const cat of flexibleCategories) {
    const curUnits = Math.floor((cat.currentAllocationPaise || 0) / unit);
    const floor = floorUnits[cat.categoryId] || 0;
    const headroom = Math.max(0, curUnits - floor);
    const w = headroom > 0 ? headroom : Math.max(1, curUnits);
    weights[cat.categoryId] = w;
    totalWeight += w;
  }
  totalWeight = Math.max(1, totalWeight);

  const quotas = flexibleCategories.map(cat => {
    const w = weights[cat.categoryId] || 1;
    const integerPart = Math.floor((flexibleUnitsToDistribute * w) / totalWeight);
    const remainder = (flexibleUnitsToDistribute * w) % totalWeight;
    return { categoryId: cat.categoryId, integerPart, remainder };
  });

  const baseAllocated = quotas.reduce((sum, q) => sum + q.integerPart, 0);
  const leftoverUnits = flexibleUnitsToDistribute - baseAllocated;

  const sortedByRemainder = [...quotas].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return a.categoryId - b.categoryId;
  });
  const bonusRecipients = new Set(
    sortedByRemainder.slice(0, Math.max(0, leftoverUnits)).map(q => q.categoryId),
  );

  const finalAdjustments = { ...pinnedAdjustments };
  for (const q of quotas) {
    const floor = floorUnits[q.categoryId] || 0;
    const bonus = bonusRecipients.has(q.categoryId) ? 1 : 0;
    finalAdjustments[q.categoryId] = (floor + q.integerPart + bonus) * unit;
  }

  const flexibleAdjustedPaise = flexibleCategories.reduce(
    (sum, c) => sum + (finalAdjustments[c.categoryId] || 0),
    0,
  );
  const remainderPaise = availableForFlexiblePaise - flexibleAdjustedPaise;
  if (remainderPaise > 0 && flexibleCategories.length > 0) {
    const topCatId = flexibleCategories[0].categoryId;
    finalAdjustments[topCatId] = (finalAdjustments[topCatId] || 0) + remainderPaise;
  }

  return {
    adjustments: finalAdjustments,
    success: true,
    errorMessage: null,
  };
}

/**
 * Computes 50 / 30 / 20 bucket target pools in integer paise from monthly planned income.
 */
export function getBucketTargetPaise(incomePaise, bucket) {
  const totalRupees = Math.floor(Math.max(0, incomePaise || 0) / 100);
  const needsRupees = Math.floor((totalRupees * 50) / 100);
  const wantsRupees = Math.floor((totalRupees * 30) / 100);
  const savingsRupees = totalRupees - needsRupees - wantsRupees;
  if (bucket === 'NEEDS') return needsRupees * 100;
  if (bucket === 'WANTS') return wantsRupees * 100;
  return savingsRupees * 100;
}
