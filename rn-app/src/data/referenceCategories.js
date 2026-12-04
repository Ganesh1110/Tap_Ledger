export const BudgetBucket = {
  NEEDS: 'NEEDS',
  WANTS: 'WANTS',
  SAVINGS: 'SAVINGS',
};

export const AdvancePolicy = {
  CARRY_TO_ADVANCE: 'CARRY_TO_ADVANCE',
  SWEEP_TO_SAVINGS: 'SWEEP_TO_SAVINGS',
  EXPIRE: 'EXPIRE',
};

export const AccountType = {
  BANK: 'BANK',
  CASH: 'CASH',
  CREDIT_CARD: 'CREDIT_CARD',
  WALLET: 'WALLET',
  INVESTMENT: 'INVESTMENT',
};

export const DEFAULT_CATEGORIES = [
  { id: 1, name: 'Groceries & Food', bucket: BudgetBucket.NEEDS, icon: 'ShoppingBasket', isPinned: false, sortOrder: 1, isActive: true, advancePolicy: AdvancePolicy.CARRY_TO_ADVANCE },
  { id: 2, name: 'Rent & Housing', bucket: BudgetBucket.NEEDS, icon: 'Home', isPinned: true, sortOrder: 2, isActive: true, advancePolicy: AdvancePolicy.CARRY_TO_ADVANCE },
  { id: 3, name: 'Utilities & Bills', bucket: BudgetBucket.NEEDS, icon: 'Zap', isPinned: false, sortOrder: 3, isActive: true, advancePolicy: AdvancePolicy.CARRY_TO_ADVANCE },
  { id: 4, name: 'Transport & Fuel', bucket: BudgetBucket.NEEDS, icon: 'Car', isPinned: false, sortOrder: 4, isActive: true, advancePolicy: AdvancePolicy.CARRY_TO_ADVANCE },
  { id: 5, name: 'Dining Out', bucket: BudgetBucket.WANTS, icon: 'Utensils', isPinned: false, sortOrder: 5, isActive: true, advancePolicy: AdvancePolicy.CARRY_TO_ADVANCE },
  { id: 6, name: 'Entertainment & OTT', bucket: BudgetBucket.WANTS, icon: 'Film', isPinned: false, sortOrder: 6, isActive: true, advancePolicy: AdvancePolicy.CARRY_TO_ADVANCE },
  { id: 7, name: 'Personal Shopping', bucket: BudgetBucket.WANTS, icon: 'ShoppingBag', isPinned: false, sortOrder: 7, isActive: true, advancePolicy: AdvancePolicy.CARRY_TO_ADVANCE },
  { id: 8, name: 'Emergency Fund', bucket: BudgetBucket.SAVINGS, icon: 'ShieldCheck', isPinned: false, sortOrder: 8, isActive: true, advancePolicy: AdvancePolicy.CARRY_TO_ADVANCE },
  { id: 9, name: 'Investments', bucket: BudgetBucket.SAVINGS, icon: 'TrendingUp', isPinned: false, sortOrder: 9, isActive: true, advancePolicy: AdvancePolicy.CARRY_TO_ADVANCE },
];

/**
 * Distributes monthly income across Needs (50%), Wants (30%), Savings (20%)
 * in whole-rupee increments (multiples of 100 paise), matching TapLedger's OnboardingDistribution.
 */
export function distributeIncome503020(incomePaise, categories = DEFAULT_CATEGORIES) {
  const activeCats = categories.filter(c => c.isActive !== false);
  if (!incomePaise || incomePaise <= 0) {
    return Object.fromEntries(activeCats.map(c => [c.id, 0]));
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
    const bucketCats = activeCats.filter(c => c.bucket === bucket);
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
