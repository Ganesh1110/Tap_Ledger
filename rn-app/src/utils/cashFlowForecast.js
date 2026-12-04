import { computeAccountBalances } from './budgetCalculator';
import { getDaysInMonth, getIstDateParts } from './istDate';

/**
 * Projects end-of-month liquid balance from current liquid accounts,
 * unpaid recurring commitments, credit card dues falling this month,
 * and trailing 30-day daily recurring spend (integer paise math).
 */
export function computeCashFlowForecast({
  accounts = [],
  transactions = [],
  commitments = [],
  today = new Date(),
}) {
  const todayParts = getIstDateParts(today.getTime());
  const year = todayParts.year;
  const month = todayParts.month; // 1..12
  const dayOfMonth = todayParts.day;
  const daysInMonth = getDaysInMonth(year, month);
  const daysRemainingInMonth = Math.max(0, daysInMonth - dayOfMonth);

  const accountBalances = computeAccountBalances(accounts, transactions);

  // 1. Current liquid balance (BANK, CASH, WALLET)
  let currentLiquidBalancePaise = 0;
  for (const acc of accountBalances) {
    if (acc.type === 'BANK' || acc.type === 'CASH' || acc.type === 'WALLET') {
      currentLiquidBalancePaise += acc.currentBalancePaise;
    }
  }

  const monthTxs = transactions.filter(tx => {
    if (tx.status === 'IGNORED') return false;
    const parts = getIstDateParts(tx.occurredAt || tx.createdAt);
    return (
      parts.year === year &&
      parts.month === month &&
      tx.direction === 'OUT'
    );
  });

  // 2. Upcoming unpaid commitments due on/after today in this month
  const activeCommitments = commitments.filter(c => c.active !== false);
  const upcomingItems = [];
  let upcomingCommitmentsPaise = 0;

  for (const c of activeCommitments) {
    const cName = (c.name || '').trim();
    const clampedDueDay = Math.min(Math.max(1, c.dueDay || 1), daysInMonth);
    const isPaidThisMonth = monthTxs.some(tx => {
      const m = (tx.merchant || '').trim().toLowerCase();
      return cName && (m.includes(cName.toLowerCase()) || cName.toLowerCase().includes(m));
    });

    if (!isPaidThisMonth && clampedDueDay >= dayOfMonth) {
      upcomingCommitmentsPaise += c.amountPaise || 0;
      upcomingItems.push({
        id: `sub-${c.id}`,
        title: cName || 'Subscription',
        amountPaise: c.amountPaise || 0,
        dueDay: clampedDueDay,
        type: 'SUBSCRIPTION',
      });
    }
  }

  // 3. Credit card dues falling between today and end of month
  let upcomingCardDuesPaise = 0;
  for (const acc of accountBalances) {
    if (acc.type !== 'CREDIT_CARD') continue;
    const outstandingPaise = acc.currentBalancePaise < 0 ? Math.abs(acc.currentBalancePaise) : 0;
    const dueDay = acc.dueDay;
    if (outstandingPaise > 0 && dueDay >= 1 && dueDay <= 31) {
      const clampedDueDay = Math.min(dueDay, daysInMonth);
      if (clampedDueDay >= dayOfMonth) {
        upcomingCardDuesPaise += outstandingPaise;
        upcomingItems.push({
          id: `cc-${acc.id}`,
          title: `${acc.name} Bill`,
          amountPaise: outstandingPaise,
          dueDay: clampedDueDay,
          type: 'CREDIT_CARD_DUE',
        });
      }
    }
  }

  // 4. Trailing 30-day daily recurring spend (excluding known commitments)
  const thirtyDaysAgoMs = today.getTime() - 30 * 24 * 60 * 60 * 1000;
  const commitmentNames = activeCommitments.map(c => (c.name || '').trim().toLowerCase()).filter(Boolean);

  const trailingOutTxs = transactions.filter(tx => {
    const ts = tx.occurredAt || tx.createdAt;
    if (ts < thirtyDaysAgoMs || ts > today.getTime()) return false;
    if (tx.direction !== 'OUT' || tx.kind === 'TRANSFER') return false;
    const m = (tx.merchant || '').trim().toLowerCase();
    return !commitmentNames.some(name => m.includes(name) || name.includes(m));
  });

  const totalTrailingPaise = trailingOutTxs.reduce((sum, tx) => sum + (tx.amountPaise || 0), 0);
  let effectiveDays = 30;
  if (trailingOutTxs.length > 0) {
    const earliestTs = Math.min(...trailingOutTxs.map(tx => tx.occurredAt || tx.createdAt));
    const spanDays = Math.floor((today.getTime() - earliestTs) / (24 * 60 * 60 * 1000)) + 1;
    effectiveDays = Math.min(30, Math.max(1, spanDays));
  }

  const dailyRecurringSpendPaise = Math.floor(totalTrailingPaise / effectiveDays);
  const projectedRemainingSpendPaise = dailyRecurringSpendPaise * daysRemainingInMonth;
  const projectedTotalOutflowPaise =
    upcomingCommitmentsPaise + upcomingCardDuesPaise + projectedRemainingSpendPaise;
  const projectedEndOfMonthBalancePaise =
    currentLiquidBalancePaise - projectedTotalOutflowPaise;

  upcomingItems.sort((a, b) => a.dueDay - b.dueDay);

  return {
    currentLiquidBalancePaise,
    upcomingCommitmentsPaise,
    upcomingCardDuesPaise,
    dailyRecurringSpendPaise,
    projectedRemainingSpendPaise,
    projectedTotalOutflowPaise,
    projectedEndOfMonthBalancePaise,
    daysRemainingInMonth,
    upcomingItems,
  };
}
