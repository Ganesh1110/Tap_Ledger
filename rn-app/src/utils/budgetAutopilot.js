import { DEFAULT_CATEGORIES } from '../data/referenceCategories';

export const MIN_RECOMMENDED_MONTHS = 3;
export const MAX_TRAILING_MONTHS = 6;

/**
 * Computes next-month budget allocation suggestions at month close
 * using the trailing 3-6 month average actual spend per category (integer paise).
 */
export function computeBudgetAutopilot({
  year,
  month,
  allocations = {},
  categories = DEFAULT_CATEGORIES,
  transactions = [],
}) {
  // Build list of up to 6 trailing (year, month) pairs ending at (year, month)
  const windowMonths = [];
  let y = year;
  let m = month;
  for (let i = 0; i < MAX_TRAILING_MONTHS; i++) {
    windowMonths.push({ year: y, month: m });
    if (m === 1) {
      y -= 1;
      m = 12;
    } else {
      m -= 1;
    }
  }

  // Only include months that actually have at least 1 expense transaction (plus current month)
  const activeMonths = windowMonths.filter((wm, idx) => {
    if (idx === 0) return true;
    return transactions.some(tx => {
      const d = new Date(tx.occurredAt || tx.createdAt);
      return (
        d.getFullYear() === wm.year &&
        d.getMonth() + 1 === wm.month &&
        tx.kind === 'EXPENSE'
      );
    });
  });

  const monthsSampled = activeMonths.length;

  const activeCategories = (categories || DEFAULT_CATEGORIES).filter(c => c.isActive !== false);
  const suggestions = activeCategories.map(cat => {
    let totalSpendPaise = 0;
    for (const wm of activeMonths) {
      for (const tx of transactions) {
        if (tx.kind !== 'EXPENSE' || tx.categoryId !== cat.id) continue;
        const d = new Date(tx.occurredAt || tx.createdAt);
        if (d.getFullYear() === wm.year && d.getMonth() + 1 === wm.month) {
          totalSpendPaise += tx.amountPaise || 0;
        }
      }
    }

    const rawAveragePaise =
      monthsSampled > 0 ? Math.floor(totalSpendPaise / monthsSampled) : 0;
    const suggestedBudgetPaise = Math.floor((rawAveragePaise + 50) / 100) * 100;
    const currentBudgetPaise = allocations[cat.id] || 0;

    return {
      categoryId: cat.id,
      categoryName: cat.name,
      bucket: cat.bucket,
      currentBudgetPaise,
      trailingAverageSpendPaise: rawAveragePaise,
      suggestedBudgetPaise,
      deltaPaise: suggestedBudgetPaise - currentBudgetPaise,
      monthsSampled,
    };
  });

  return {
    suggestions,
    maxMonthsSampled: monthsSampled,
    hasMinimumHistory: monthsSampled >= MIN_RECOMMENDED_MONTHS,
    totalCurrentBudgetPaise: suggestions.reduce((s, x) => s + x.currentBudgetPaise, 0),
    totalSuggestedBudgetPaise: suggestions.reduce((s, x) => s + x.suggestedBudgetPaise, 0),
  };
}
