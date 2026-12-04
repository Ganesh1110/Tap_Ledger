import { computeBudgetAutopilot } from './budgetAutopilot';
import {
  computeAccountBalances,
  computeMonthlySummary,
  computeNetWorth,
} from './budgetCalculator';
import { computeCashFlowForecast } from './cashFlowForecast';
import { formatPaiseToRupees } from './moneyFormatter';

export const QUICK_PROMPTS = [
  'What is my net worth?',
  'How much is safe to spend today?',
  'End-of-month cash-flow forecast?',
  'Where am I spending the most?',
  'Suggest next month budget?',
];

export function answerFinancialQuery({
  query,
  ledgerState,
  selectedYear,
  selectedMonth,
}) {
  const q = (query || '').trim().toLowerCase();
  const accounts = ledgerState?.accounts || [];
  const transactions = ledgerState?.transactions || [];
  const categories = ledgerState?.categories || [];
  const allocations = ledgerState?.allocations || {};
  const commitments = ledgerState?.commitments || [];
  const loans = ledgerState?.loans || [];

  const balances = computeAccountBalances(accounts, transactions);
  const netWorth = computeNetWorth(balances);
  const summary = computeMonthlySummary({
    year: selectedYear,
    month: selectedMonth,
    incomePaise: ledgerState?.incomePaise || 0,
    allocations,
    categories,
    transactions,
  });
  const forecast = computeCashFlowForecast({
    accounts,
    transactions,
    commitments,
  });

  if (!q) {
    return 'Ask me anything about your net worth, safe daily spend, cash-flow forecast, top categories, loans, or budget suggestions.';
  }

  if (q.includes('net worth') || q.includes('balance') && !q.includes('forecast')) {
    return (
      `Your current Net Worth is ${formatPaiseToRupees(netWorth.netWorthPaise)} ` +
      `(Assets: ${formatPaiseToRupees(netWorth.assetsPaise)}, ` +
      `Liabilities: ${formatPaiseToRupees(netWorth.liabilitiesPaise)} across ${balances.length} active account(s)).`
    );
  }

  if (q.includes('safe') || q.includes('daily') || q.includes('afford') || q.includes('today')) {
    return (
      `Your Safe Daily Spend is ${formatPaiseToRupees(summary.safeDailyPaise)}/day ` +
      `for the remaining ${summary.daysRemaining} day(s) this month. ` +
      `You have ${formatPaiseToRupees(summary.remainingSpendBudgetPaise)} of your spend budget left.`
    );
  }

  if (q.includes('forecast') || q.includes('end of month') || q.includes('end-of-month') || q.includes('cash flow')) {
    return (
      `Projected End-of-Month Liquid Balance: ${formatPaiseToRupees(forecast.projectedEndOfMonthBalancePaise, { showSign: true })}.\n` +
      `• Current Liquid: ${formatPaiseToRupees(forecast.currentLiquidBalancePaise)}\n` +
      `• Upcoming Bills/Subs: -${formatPaiseToRupees(forecast.upcomingCommitmentsPaise)}\n` +
      `• Card Dues This Month: -${formatPaiseToRupees(forecast.upcomingCardDuesPaise)}\n` +
      `• Est. Daily Spend (${forecast.daysRemainingInMonth}d): -${formatPaiseToRupees(forecast.projectedRemainingSpendPaise)}`
    );
  }

  if (q.includes('top') || q.includes('most') || q.includes('spend') || q.includes('category')) {
    const top = [...summary.categorySummaries]
      .filter(c => c.spentPaise > 0)
      .sort((a, b) => b.spentPaise - a.spentPaise)
      .slice(0, 3);
    if (top.length === 0) {
      return 'No expenses have been logged for this month yet.';
    }
    const lines = top.map(
      (c, i) => `${i + 1}. ${c.name}: ${formatPaiseToRupees(c.spentPaise)} (${c.percentageUsed}% of budget)`,
    );
    return `Top spending categories this month (Total spent: ${formatPaiseToRupees(summary.totalSpentPaise)}):\n${lines.join('\n')}`;
  }

  if (q.includes('autopilot') || q.includes('suggest') || q.includes('next month') || q.includes('budget')) {
    const autopilot = computeBudgetAutopilot({
      year: selectedYear,
      month: selectedMonth,
      allocations,
      categories,
      transactions,
    });
    const changed = autopilot.suggestions.filter(s => s.deltaPaise !== 0).slice(0, 4);
    if (changed.length === 0) {
      return `Your current allocations (${formatPaiseToRupees(autopilot.totalCurrentBudgetPaise)}) already match your trailing average.`;
    }
    const lines = changed.map(
      s => `• ${s.categoryName}: ${formatPaiseToRupees(s.suggestedBudgetPaise)} (${s.deltaPaise > 0 ? '+' : '-'}${formatPaiseToRupees(Math.abs(s.deltaPaise))})`,
    );
    return `Budget Autopilot suggestions (${autopilot.maxMonthsSampled}-month average):\n${lines.join('\n')}`;
  }

  if (q.includes('loan') || q.includes('emi') || q.includes('debt')) {
    if (loans.length === 0) {
      return 'You have no loans tracked right now.';
    }
    const totalEmi = loans.reduce((s, l) => s + (l.emiPaise || 0), 0);
    return `You have ${loans.length} active loan(s) with total monthly EMI of ${formatPaiseToRupees(totalEmi)}.`;
  }

  if (q.includes('subscription') || q.includes('bill') || q.includes('recurring')) {
    if (commitments.length === 0) {
      return 'No recurring subscriptions or bills are tracked yet. Add them in the Insights tab.';
    }
    const total = commitments.reduce((s, c) => s + (c.amountPaise || 0), 0);
    return `You have ${commitments.length} tracked subscription(s)/bill(s) totaling ${formatPaiseToRupees(total)}/month.`;
  }

  return (
    `Summary for this month:\n` +
    `• Net Worth: ${formatPaiseToRupees(netWorth.netWorthPaise)}\n` +
    `• Spent: ${formatPaiseToRupees(summary.totalSpentPaise)} / ${formatPaiseToRupees(summary.nonSavingsBudgetPaise)}\n` +
    `• Safe Daily Spend: ${formatPaiseToRupees(summary.safeDailyPaise)}/day\n` +
    `• Projected EOM Balance: ${formatPaiseToRupees(forecast.projectedEndOfMonthBalancePaise)}`
  );
}
