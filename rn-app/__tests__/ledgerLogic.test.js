import { computeAccountBalances, computeMonthlySummary, computeNetWorth } from '../src/utils/budgetCalculator';
import { calculateBucketRebalance, getBucketTargetPaise } from '../src/utils/bucketRebalanceCalculator';
import { getIstDateParts } from '../src/utils/istDate';
import { formatPaiseToRupees, parseRupeesToPaise } from '../src/utils/moneyFormatter';
import { hashMpin, verifyMpinHash } from '../src/utils/mpinCrypto';
import { restoreLedgerBackupJson, validateLedgerBackupJson } from '../src/storage/ledgerStorage';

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

  test('auto-aligns flexible categories while protecting pinned fixed bills', () => {
    const needsLimit = getBucketTargetPaise(100000_00, 'NEEDS'); // 50,000.00
    expect(needsLimit).toBe(50000_00);

    const res = calculateBucketRebalance({
      targetBucketLimitPaise: needsLimit,
      targetCategoryAllocationPaise: 10000_00,
      existingCategories: [
        { categoryId: 2, currentAllocationPaise: 20000_00, spentPaise: 0, isPinned: true },
        { categoryId: 1, currentAllocationPaise: 12000_00, spentPaise: 4000_00, isPinned: false },
        { categoryId: 3, currentAllocationPaise: 8000_00, spentPaise: 1000_00, isPinned: false },
      ],
    });
    expect(res.success).toBe(true);
    expect(res.adjustments[2]).toBe(20000_00); // Pinned category untouched
    expect(res.adjustments[1] + res.adjustments[3]).toBe(20000_00); // Remaining 20,000
    expect(res.adjustments[1]).toBeGreaterThanOrEqual(4000_00);
    expect(res.adjustments[3]).toBeGreaterThanOrEqual(1000_00);

    const overflow = calculateBucketRebalance({
      targetBucketLimitPaise: needsLimit,
      targetCategoryAllocationPaise: 35000_00,
      existingCategories: [
        { categoryId: 2, currentAllocationPaise: 20000_00, spentPaise: 0, isPinned: true },
      ],
    });
    expect(overflow.success).toBe(false);
    expect(overflow.errorMessage).toContain('Fixed/pinned bills');
  });

  test('hashes MPIN with unique salt and verifies without plaintext storage', () => {
    const hashedA = hashMpin('4829');
    const hashedB = hashMpin('4829');
    expect(hashedA.salt).not.toBe(hashedB.salt);
    expect(hashedA.hash).not.toBe('4829');
    expect(hashedA.hash).not.toBe(hashedB.hash);

    const serialized = JSON.stringify(hashedA);
    expect(verifyMpinHash('4829', serialized)).toBe(true);
    expect(verifyMpinHash('0000', serialized)).toBe(false);
  });

  test('validates backup JSON schema before restoring', async () => {
    expect(() => validateLedgerBackupJson('not json')).toThrow('Invalid JSON');
    expect(() => validateLedgerBackupJson(JSON.stringify({ data: { accounts: [] } }))).toThrow(
      'no accounts',
    );
    expect(() =>
      validateLedgerBackupJson(
        JSON.stringify({
          data: {
            accounts: [{ id: 1, name: 'Bank', openingBalancePaise: 1000_00 }],
            transactions: [{ id: 1, kind: 'EXPENSE', amountPaise: -50 }],
          },
        }),
      ),
    ).toThrow('invalid transaction');

    const validJson = JSON.stringify({
      schemaVersion: 1,
      data: {
        incomePaise: 50000_00,
        accounts: [{ id: 1, name: 'HDFC', type: 'BANK', openingBalancePaise: 12000_00 }],
        transactions: [{ id: 1, kind: 'EXPENSE', direction: 'OUT', accountId: 1, amountPaise: 250_00 }],
      },
    });
    const checked = validateLedgerBackupJson(validJson);
    expect(checked.summary.accountsCount).toBe(1);
    expect(checked.summary.transactionsCount).toBe(1);

    const restored = await restoreLedgerBackupJson(validJson);
    expect(restored.accounts).toHaveLength(1);
    expect(restored.transactions).toHaveLength(1);
  });
});
