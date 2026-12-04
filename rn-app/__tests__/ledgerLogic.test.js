import { computeAccountBalances, computeMonthlySummary, computeNetWorth } from '../src/utils/budgetCalculator';
import { getIstDateParts } from '../src/utils/istDate';
import { formatPaiseToRupees, parseRupeesToPaise } from '../src/utils/moneyFormatter';

describe('TapLedger JS core logic', () => {
  test('parses and formats integer paise in Indian numbering', () => {
    expect(parseRupeesToPaise('1,50,000.50')).toBe(15000050);
    expect(formatPaiseToRupees(15000050)).toBe('₹1,50,000.50');
  });

  test('computes IST date parts deterministically', () => {
    // 2026-12-03T20:00:00Z -> 2026-12-04T01:30:00+05:30 (IST)
    const epoch = Date.UTC(2026, 11, 3, 20, 0, 0);
    const parts = getIstDateParts(epoch);
    expect(parts.year).toBe(2026);
    expect(parts.month).toBe(12);
    expect(parts.day).toBe(4);
  });

  test('transfers update both accounts without inflating monthly spend', () => {
    const accounts = [
      { id: 1, name: 'Bank', type: 'BANK', openingBalancePaise: 50000_00 },
      { id: 2, name: 'Card', type: 'CREDIT_CARD', openingBalancePaise: -10000_00 },
    ];
    const now = Date.UTC(2026, 11, 4, 6, 0, 0);
    const txs = [
      { id: 1, kind: 'TRANSFER', direction: 'OUT', accountId: 1, toAccountId: 2, amountPaise: 10000_00, occurredAt: now },
      { id: 2, kind: 'EXPENSE', direction: 'OUT', accountId: 1, categoryId: 1, amountPaise: 500_00, occurredAt: now },
    ];

    const balances = computeAccountBalances(accounts, txs);
    expect(balances.find(a => a.id === 1).currentBalancePaise).toBe(39500_00);
    expect(balances.find(a => a.id === 2).currentBalancePaise).toBe(0);

    const netWorth = computeNetWorth(balances);
    expect(netWorth.netWorthPaise).toBe(39500_00);

    const summary = computeMonthlySummary({
      year: 2026,
      month: 12,
      incomePaise: 75000_00,
      allocations: { 1: 10000_00 },
      transactions: txs,
    });
    expect(summary.totalSpentPaise).toBe(500_00);
  });
});
