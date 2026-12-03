export const BudgetBucket = {
  NEEDS: 'NEEDS',
  WANTS: 'WANTS',
  SAVINGS: 'SAVINGS',
};

export const AccountType = {
  BANK: 'BANK',
  CASH: 'CASH',
  CREDIT_CARD: 'CREDIT_CARD',
  WALLET: 'WALLET',
  INVESTMENT: 'INVESTMENT',
};

export const DEFAULT_CATEGORIES = [
  { id: 1, name: 'Groceries & Food', bucket: BudgetBucket.NEEDS, sortOrder: 1 },
  { id: 2, name: 'Rent & Housing', bucket: BudgetBucket.NEEDS, sortOrder: 2 },
  { id: 3, name: 'Utilities & Bills', bucket: BudgetBucket.NEEDS, sortOrder: 3 },
  { id: 4, name: 'Transport & Fuel', bucket: BudgetBucket.NEEDS, sortOrder: 4 },
  { id: 5, name: 'Dining Out', bucket: BudgetBucket.WANTS, sortOrder: 5 },
  { id: 6, name: 'Entertainment & OTT', bucket: BudgetBucket.WANTS, sortOrder: 6 },
  { id: 7, name: 'Personal Shopping', bucket: BudgetBucket.WANTS, sortOrder: 7 },
  { id: 8, name: 'Emergency Fund', bucket: BudgetBucket.SAVINGS, sortOrder: 8 },
  { id: 9, name: 'Investments', bucket: BudgetBucket.SAVINGS, sortOrder: 9 },
];

/**
 * Distributes monthly income across Needs (50%), Wants (30%), Savings (20%)
 * in whole-rupee increments (multiples of 100 paise), matching TapLedger's OnboardingDistribution.
 */
export function distributeIncome503020(incomePaise, categories = DEFAULT_CATEGORIES) {
  if (!incomePaise || incomePaise <= 0) {
    return Object.fromEntries(categories.map(c => [c.id, 0]));
  }

  const totalRupees = Math.floor(incomePaise / 100);
  const needsRupees = Math.floor((totalRupees * 50) / 100);
  const wantsRupees = Math.floor((totalRupees * 30) / 100);
  const savingsRupees = totalRupees - needsRupees - wantsRupees;

  const bucketTargets = {
    [BudgetBucket.NEEDS]: needsRupees * 100,
    [BudgetBucket.WANTS]: wantsRupees * 100,
    [BudgetBucket.SAVINGS]: savingsRupees * 100,
  };

  const allocations = {};
  for (const bucket of [BudgetBucket.NEEDS, BudgetBucket.WANTS, BudgetBucket.SAVINGS]) {
    const bucketCats = categories.filter(c => c.bucket === bucket);
    if (bucketCats.length === 0) continue;
    const targetRupees = Math.floor(bucketTargets[bucket] / 100);
    const perCatRupees = Math.floor(targetRupees / bucketCats.length);
    const remainderRupees = targetRupees - perCatRupees * bucketCats.length;
    bucketCats.forEach((cat, idx) => {
      allocations[cat.id] = (perCatRupees + (idx === 0 ? remainderRupees : 0)) * 100;
    });
  }
  return allocations;
}
