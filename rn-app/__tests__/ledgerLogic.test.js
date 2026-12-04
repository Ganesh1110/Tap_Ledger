import { computeAccountBalances, computeMonthlySummary, computeNetWorth } from '../src/utils/budgetCalculator';
import { calculateBucketRebalance, getBucketTargetPaise } from '../src/utils/bucketRebalanceCalculator';
import { getIstDateParts } from '../src/utils/istDate';
import { formatPaiseToRupees, parseRupeesToPaise } from '../src/utils/moneyFormatter';
import { getLockoutDelayMs, hashMpin, isLegacyPlainMpin, verifyMpinHash } from '../src/utils/mpinCrypto';
import {
  clearMpinLockoutState,
  getMpinLockoutState,
  hasRestoreSnapshot,
  resetOnboardingState,
  restoreLedgerBackupJson,
  saveMpinLockoutState,
  setStoredMpin,
  undoLastRestore,
  upgradeLegacyMpinIfNeeded,
  validateLedgerBackupJson,
  verifyMpinWithLockout,
} from '../src/storage/ledgerStorage';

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

  test('persists MPIN lockout state and upgrades legacy plain-text PINs', async () => {
    await saveMpinLockoutState({ attempts: 5, lockedUntilMs: 9999999999999 });
    const locked = await getMpinLockoutState();
    expect(locked.attempts).toBe(5);
    expect(locked.lockedUntilMs).toBe(9999999999999);

    await clearMpinLockoutState();
    const cleared = await getMpinLockoutState();
    expect(cleared.attempts).toBe(0);

    expect(isLegacyPlainMpin('1234')).toBe(true);
    const upgraded = await upgradeLegacyMpinIfNeeded('1234', '1234');
    expect(isLegacyPlainMpin(upgraded)).toBe(false);
    expect(verifyMpinHash('1234', upgraded)).toBe(true);
  });

  test('rejects duplicate/unknown account IDs and supports restore rollback', async () => {
    expect(() =>
      validateLedgerBackupJson(
        JSON.stringify({
          data: {
            accounts: [
              { id: 1, name: 'A', openingBalancePaise: 0 },
              { id: 1, name: 'B', openingBalancePaise: 0 },
            ],
          },
        }),
      ),
    ).toThrow('Duplicate account ID');

    expect(() =>
      validateLedgerBackupJson(
        JSON.stringify({
          data: {
            accounts: [{ id: 1, name: 'A', openingBalancePaise: 0 }],
            transactions: [{ id: 1, kind: 'EXPENSE', accountId: 99, amountPaise: 100 }],
          },
        }),
      ),
    ).toThrow('unknown account ID');

    const initialBackup = JSON.stringify({
      data: {
        incomePaise: 60000_00,
        accounts: [{ id: 1, name: 'Original Bank', type: 'BANK', openingBalancePaise: 10000_00 }],
        transactions: [],
      },
    });
    await restoreLedgerBackupJson(initialBackup);

    const replacementBackup = JSON.stringify({
      data: {
        incomePaise: 80000_00,
        accounts: [{ id: 2, name: 'Replaced Bank', type: 'BANK', openingBalancePaise: 5000_00 }],
        transactions: [],
      },
    });
    const replaced = await restoreLedgerBackupJson(replacementBackup);
    expect(replaced.accounts[0].name).toBe('Replaced Bank');
    expect(await hasRestoreSnapshot()).toBe(true);

    const rolledBack = await undoLastRestore();
    expect(rolledBack.accounts[0].name).toBe('Original Bank');
    expect(await hasRestoreSnapshot()).toBe(false);
  });

  test('restore with no prior ledger clears stale snapshot, and reset clears lockout & snapshot', async () => {
    const backup = JSON.stringify({
      data: {
        incomePaise: 50000_00,
        accounts: [{ id: 1, name: 'Primary Bank', type: 'BANK', openingBalancePaise: 1000_00 }],
        transactions: [],
      },
    });
    // Create an initial ledger + snapshot via two restores
    await restoreLedgerBackupJson(backup);
    await restoreLedgerBackupJson(backup);
    expect(await hasRestoreSnapshot()).toBe(true);

    // Set lockout and verify reset clears both lockout and snapshot
    await saveMpinLockoutState({ attempts: 4, lockoutLevel: 2, lockedUntilMs: 9999999999999 });
    await resetOnboardingState();
    expect(await hasRestoreSnapshot()).toBe(false);
    const afterResetLockout = await getMpinLockoutState();
    expect(afterResetLockout.attempts).toBe(0);
    expect(afterResetLockout.lockoutLevel).toBe(0);

    // Restore on an empty ledger (no prior ledger) must NOT leave any snapshot
    await restoreLedgerBackupJson(backup);
    expect(await hasRestoreSnapshot()).toBe(false);

    // setStoredMpin clears any stale lockout
    await saveMpinLockoutState({ attempts: 3, lockoutLevel: 1, lockedUntilMs: 0 });
    await setStoredMpin('5678');
    const afterSetPin = await getMpinLockoutState();
    expect(afterSetPin.attempts).toBe(0);
    expect(afterSetPin.lockoutLevel).toBe(0);

    // Escalating lockout delays
    expect(getLockoutDelayMs(0)).toBe(30_000);
    expect(getLockoutDelayMs(1)).toBe(120_000);
    expect(getLockoutDelayMs(2)).toBe(600_000);
    expect(getLockoutDelayMs(3)).toBe(3_600_000);
    expect(getLockoutDelayMs(9)).toBe(3_600_000);
  });

  test('verifyMpinWithLockout refuses wrong MPIN, enforces escalating lockout, and clears on success', async () => {
    const storedHash = await setStoredMpin('2468');

    // 4 wrong attempts -> refused with remaining tries
    for (let i = 1; i <= 4; i++) {
      const res = await verifyMpinWithLockout('0000', storedHash, 1000);
      expect(res.ok).toBe(false);
      expect(res.lockedOut).toBe(false);
      expect(res.attemptsLeft).toBe(5 - i);
    }

    // 5th wrong attempt -> triggers 30s lockout
    const locked = await verifyMpinWithLockout('0000', storedHash, 1000);
    expect(locked.ok).toBe(false);
    expect(locked.lockedOut).toBe(true);
    expect(locked.secondsLeft).toBe(30);

    // Even the right MPIN is refused while locked out
    const duringLockout = await verifyMpinWithLockout('2468', storedHash, 15_000);
    expect(duringLockout.ok).toBe(false);
    expect(duringLockout.lockedOut).toBe(true);
    expect(duringLockout.secondsLeft).toBe(16);

    // After cooldown expires, right MPIN unlocks and resets lockout level
    const afterCooldown = await verifyMpinWithLockout('2468', storedHash, 35_000);
    expect(afterCooldown.ok).toBe(true);
    const cleared = await getMpinLockoutState();
    expect(cleared.attempts).toBe(0);
    expect(cleared.lockoutLevel).toBe(0);

    // Concurrent double-tap ignores the overlapping second call without undercounting
    const [first, second] = await Promise.all([
      verifyMpinWithLockout('0000', storedHash, 40_000),
      verifyMpinWithLockout('0000', storedHash, 40_000),
    ]);
    expect(first.attemptsLeft).toBe(4);
    expect(second.busy).toBe(true);
  });
});
