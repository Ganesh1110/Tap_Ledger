import { BudgetBucket, DEFAULT_CATEGORIES } from '../data/referenceCategories';

export function computeAccountBalances(accounts = [], transactions = []) {
  return accounts
    .filter(a => a.isActive !== false)
    .map(acc => {
      let incomingPaise = 0;
      let outgoingPaise = 0;
      for (const tx of transactions) {
        if (tx.accountId !== acc.id || tx.status === 'IGNORED') continue;
        if (tx.direction === 'IN') {
          incomingPaise += tx.amountPaise || 0;
        } else {
          outgoingPaise += tx.amountPaise || 0;
        }
      }
      const currentBalancePaise =
        (acc.openingBalancePaise || 0) + incomingPaise - outgoingPaise;
      return {
        ...acc,
        incomingPaise,
        outgoingPaise,
        currentBalancePaise,
      };
    });
}

export function computeNetWorth(accountSummaries = []) {
  let assetsPaise = 0;
  let liabilitiesPaise = 0;
  for (const acc of accountSummaries) {
    if (acc.type === 'CREDIT_CARD' || acc.type === 'LOAN') {
      if (acc.currentBalancePaise < 0) {
        liabilitiesPaise += Math.abs(acc.currentBalancePaise);
      } else {
        assetsPaise += acc.currentBalancePaise;
      }
    } else {
      assetsPaise += acc.currentBalancePaise;
    }
  }
  return {
    assetsPaise,
    liabilitiesPaise,
    netWorthPaise: assetsPaise - liabilitiesPaise,
  };
}

export function computeMonthlySummary({
  year,
  month, // 1..12
  incomePaise = 0,
  allocations = {},
  categories = DEFAULT_CATEGORIES,
  transactions = [],
}) {
  const monthTxs = transactions.filter(tx => {
    if (tx.status === 'IGNORED') return false;
    const d = new Date(tx.occurredAt || tx.createdAt);
    return d.getFullYear() === year && d.getMonth() + 1 === month;
  });

  const actualIncomePaise = monthTxs
    .filter(tx => tx.kind === 'INCOME')
    .reduce((sum, tx) => sum + (tx.amountPaise || 0), 0);

  const spentByCategory = {};
  for (const tx of monthTxs) {
    if (tx.kind === 'EXPENSE' && tx.categoryId) {
      spentByCategory[tx.categoryId] =
        (spentByCategory[tx.categoryId] || 0) + (tx.amountPaise || 0);
    }
  }

  const activeCategories = (categories || DEFAULT_CATEGORIES).filter(c => c.isActive !== false);
  const categorySummaries = activeCategories.map(cat => {
    const budgetedPaise = allocations[cat.id] || 0;
    const spentPaise = spentByCategory[cat.id] || 0;
    const remainingPaise = budgetedPaise - spentPaise;
    const pct =
      budgetedPaise > 0
        ? Math.min(999, Math.floor((spentPaise * 100) / budgetedPaise))
        : 0;
    return {
      ...cat,
      budgetedPaise,
      spentPaise,
      remainingPaise,
      percentageUsed: pct,
      isWarning: cat.bucket !== BudgetBucket.SAVINGS && pct >= 80 && pct <= 100,
      isExceeded: cat.bucket !== BudgetBucket.SAVINGS && spentPaise > budgetedPaise,
    };
  });

  const bucketSummaries = {};
  for (const bucket of [BudgetBucket.NEEDS, BudgetBucket.WANTS, BudgetBucket.SAVINGS]) {
    const cats = categorySummaries.filter(c => c.bucket === bucket);
    bucketSummaries[bucket] = {
      budgetedPaise: cats.reduce((s, c) => s + c.budgetedPaise, 0),
      spentPaise: cats.reduce((s, c) => s + c.spentPaise, 0),
    };
  }

  const totalBudgetedPaise = categorySummaries.reduce((s, c) => s + c.budgetedPaise, 0);
  const totalSpentPaise = categorySummaries
    .filter(c => c.bucket !== BudgetBucket.SAVINGS)
    .reduce((s, c) => s + c.spentPaise, 0);
  const nonSavingsBudgetPaise = categorySummaries
    .filter(c => c.bucket !== BudgetBucket.SAVINGS)
    .reduce((s, c) => s + c.budgetedPaise, 0);
  const remainingSpendBudgetPaise = nonSavingsBudgetPaise - totalSpentPaise;

  const now = new Date();
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() + 1 === month;
  const daysInMonth = new Date(year, month, 0).getDate();
  const daysRemaining = isCurrentMonth
    ? Math.max(1, daysInMonth - now.getDate() + 1)
    : daysInMonth;
  const safeDailyPaise =
    remainingSpendBudgetPaise > 0
      ? Math.floor(remainingSpendBudgetPaise / daysRemaining)
      : 0;

  return {
    incomePaise,
    actualIncomePaise,
    totalBudgetedPaise,
    totalSpentPaise,
    nonSavingsBudgetPaise,
    remainingSpendBudgetPaise,
    safeDailyPaise,
    daysRemaining,
    bucketSummaries,
    categorySummaries,
    monthTransactions: monthTxs,
  };
}
