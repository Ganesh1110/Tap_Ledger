import AsyncStorage from '@react-native-async-storage/async-storage';
import { AdvancePolicy, DEFAULT_CATEGORIES } from '../data/referenceCategories';
import { getLockoutDelayMs, hashMpin, isLegacyPlainMpin, verifyMpinHash } from '../utils/mpinCrypto';

const KEYS = {
  ONBOARDING_DONE: '@tapledger/onboarding_done',
  LEDGER_STATE: '@tapledger/ledger_state',
  MPIN: '@tapledger/mpin',
  MPIN_LOCKOUT: '@tapledger/mpin_lockout',
  RESTORE_SNAPSHOT: '@tapledger/restore_snapshot',
};

export async function isOnboardingComplete() {
  const val = await AsyncStorage.getItem(KEYS.ONBOARDING_DONE);
  return val === 'true';
}

export async function saveOnboardingSetup({
  incomePaise,
  bankAccounts,
  cashBalancePaise,
  creditCards,
  allocations,
}) {
  const now = Date.now();
  const state = {
    incomePaise,
    accounts: [
      ...bankAccounts.map((b, idx) => ({
        id: idx + 1,
        name: b.name.trim(),
        type: 'BANK',
        identifierLast4: b.identifierLast4 || null,
        openingBalancePaise: b.balancePaise,
        isSavings: Boolean(b.isSavings),
        isActive: true,
        createdAt: now,
      })),
      ...(cashBalancePaise > 0
        ? [
            {
              id: bankAccounts.length + 1,
              name: 'Cash Wallet',
              type: 'CASH',
              identifierLast4: null,
              openingBalancePaise: cashBalancePaise,
              isSavings: false,
              isActive: true,
              createdAt: now,
            },
          ]
        : []),
      ...creditCards.map((c, idx) => ({
        id: bankAccounts.length + 10 + idx,
        name: c.name.trim(),
        type: 'CREDIT_CARD',
        identifierLast4: c.identifierLast4 || null,
        openingBalancePaise: -Math.abs(c.outstandingPaise),
        creditLimitPaise: c.creditLimitPaise || null,
        dueDay: c.dueDay || null,
        isSavings: false,
        isActive: true,
        createdAt: now,
      })),
    ],
    allocations,
    categories: DEFAULT_CATEGORIES.map(c => ({ ...c })),
    transactions: [],
    merchantRules: [],
    commitments: [],
    loans: [],
    fixedDeposits: [],
    closedPeriods: [],
    playfulMode: true,
    onboardedAt: now,
  };

  await AsyncStorage.setItem(KEYS.LEDGER_STATE, JSON.stringify(state));
  await AsyncStorage.setItem(KEYS.ONBOARDING_DONE, 'true');
  return state;
}

export async function loadLedgerState() {
  const raw = await AsyncStorage.getItem(KEYS.LEDGER_STATE);
  if (!raw) return null;
  const parsed = JSON.parse(raw);
  return {
    incomePaise: parsed.incomePaise || 0,
    accounts: parsed.accounts || [],
    allocations: parsed.allocations || {},
    categories:
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories
        : DEFAULT_CATEGORIES.map(c => ({ ...c })),
    transactions: parsed.transactions || [],
    merchantRules: parsed.merchantRules || [],
    commitments: parsed.commitments || [],
    loans: parsed.loans || [],
    fixedDeposits: parsed.fixedDeposits || [],
    closedPeriods: parsed.closedPeriods || [],
    playfulMode: parsed.playfulMode !== undefined ? Boolean(parsed.playfulMode) : true,
    onboardedAt: parsed.onboardedAt || Date.now(),
  };
}

export async function saveLedgerState(nextState) {
  await AsyncStorage.setItem(KEYS.LEDGER_STATE, JSON.stringify(nextState));
  return nextState;
}

export async function addTransactionToLedger(tx) {
  const current = await loadLedgerState();
  if (!current) return null;
  const newTx = {
    id: Date.now(),
    status: 'CATEGORIZED',
    ...tx,
    createdAt: Date.now(),
  };
  const nextState = {
    ...current,
    transactions: [newTx, ...current.transactions],
  };
  return saveLedgerState(nextState);
}

export async function importTransactionsToLedger(rawTxs = []) {
  const current = await loadLedgerState();
  if (!current) return null;
  const now = Date.now();
  const rules = current.merchantRules || [];

  const prepared = rawTxs.map((tx, idx) => {
    const merchantLower = (tx.merchant || '').toLowerCase();
    const matchedRule = rules.find(
      r => r.keyword && merchantLower.includes(r.keyword.toLowerCase()),
    );
    const isIncome = tx.kind === 'INCOME' || tx.direction === 'IN';
    return {
      id: now + idx,
      ...tx,
      categoryId: isIncome ? null : matchedRule ? matchedRule.categoryId : null,
      status: isIncome || matchedRule ? 'CATEGORIZED' : 'PENDING',
      createdAt: now,
    };
  });

  return saveLedgerState({
    ...current,
    transactions: [...prepared, ...current.transactions],
  });
}

export async function categorizePendingTransactionInLedger({
  txId,
  categoryId,
  rememberKeyword,
}) {
  const current = await loadLedgerState();
  if (!current) return null;

  const updatedTxs = current.transactions.map(tx =>
    tx.id === txId
      ? { ...tx, categoryId, status: 'CATEGORIZED' }
      : tx,
  );

  let updatedRules = current.merchantRules || [];
  const kw = (rememberKeyword || '').trim();
  if (kw && !updatedRules.some(r => r.keyword.toLowerCase() === kw.toLowerCase())) {
    updatedRules = [
      ...updatedRules,
      { id: Date.now(), keyword: kw, categoryId, createdAt: Date.now() },
    ];
  }

  return saveLedgerState({
    ...current,
    transactions: updatedTxs,
    merchantRules: updatedRules,
  });
}

export async function ignorePendingTransactionInLedger(txId) {
  const current = await loadLedgerState();
  if (!current) return null;
  return saveLedgerState({
    ...current,
    transactions: current.transactions.map(tx =>
      tx.id === txId ? { ...tx, status: 'IGNORED' } : tx,
    ),
  });
}

export async function addMerchantRuleToLedger({ keyword, categoryId }) {
  const current = await loadLedgerState();
  if (!current) return null;
  const kw = keyword.trim();
  const newRule = {
    id: Date.now(),
    keyword: kw,
    categoryId,
    createdAt: Date.now(),
  };
  return saveLedgerState({
    ...current,
    merchantRules: [newRule, ...(current.merchantRules || [])],
  });
}

export async function deleteMerchantRuleFromLedger(ruleId) {
  const current = await loadLedgerState();
  if (!current) return null;
  return saveLedgerState({
    ...current,
    merchantRules: (current.merchantRules || []).filter(r => r.id !== ruleId),
  });
}

export async function addAccountToLedger(account) {
  const current = await loadLedgerState();
  if (!current) return null;
  const nextId =
    current.accounts.reduce((max, a) => Math.max(max, a.id || 0), 0) + 1;
  const newAcc = {
    id: nextId,
    isActive: true,
    createdAt: Date.now(),
    ...account,
  };
  const nextState = {
    ...current,
    accounts: [...current.accounts, newAcc],
  };
  return saveLedgerState(nextState);
}

export async function addCommitmentToLedger(commitment) {
  const current = await loadLedgerState();
  if (!current) return null;
  const newCommitment = {
    id: Date.now(),
    active: true,
    createdAt: Date.now(),
    ...commitment,
  };
  return saveLedgerState({
    ...current,
    commitments: [...current.commitments, newCommitment],
  });
}

export async function applyAutopilotAllocationsInLedger(updatesMap) {
  const current = await loadLedgerState();
  if (!current) return null;
  return saveLedgerState({
    ...current,
    allocations: {
      ...current.allocations,
      ...updatesMap,
    },
  });
}

export async function closeMonthInLedger({ year, month, summary }) {
  const current = await loadLedgerState();
  if (!current) return null;
  const alreadyClosed = current.closedPeriods.some(
    p => p.year === year && p.month === month,
  );
  if (alreadyClosed) return current;
  return saveLedgerState({
    ...current,
    closedPeriods: [
      ...current.closedPeriods,
      {
        year,
        month,
        closedAt: Date.now(),
        totalIncomePaise: summary.incomePaise,
        totalBudgetedPaise: summary.totalBudgetedPaise,
        totalSpentPaise: summary.totalSpentPaise,
      },
    ],
  });
}

export async function addCategoryToLedger({
  name,
  bucket,
  icon,
  isPinned = false,
  allocationPaise = 0,
  rebalanceAdjustments = {},
  advancePolicy = AdvancePolicy.CARRY_TO_ADVANCE,
}) {
  const current = await loadLedgerState();
  if (!current) return null;
  const nextId =
    current.categories.reduce((max, c) => Math.max(max, c.id || 0), 0) + 1;
  const nextOrder =
    current.categories.reduce((max, c) => Math.max(max, c.sortOrder || 0), 0) + 1;
  const newCategory = {
    id: nextId,
    name: name.trim(),
    bucket,
    isPinned: Boolean(isPinned),
    ...(icon ? { icon } : {}),
    advancePolicy,
    sortOrder: nextOrder,
    isActive: true,
  };
  return saveLedgerState({
    ...current,
    categories: [...current.categories, newCategory],
    allocations: {
      ...current.allocations,
      ...rebalanceAdjustments,
      [nextId]: allocationPaise || current.allocations[nextId] || 0,
    },
  });
}

export async function updateCategoryInLedger(categoryId, patch) {
  const current = await loadLedgerState();
  if (!current) return null;
  const { allocationPaise, rebalanceAdjustments, ...catPatch } = patch || {};
  const nextAllocations = {
    ...current.allocations,
    ...(rebalanceAdjustments || {}),
  };
  if (allocationPaise !== undefined) {
    nextAllocations[categoryId] = allocationPaise;
  }
  return saveLedgerState({
    ...current,
    categories: current.categories.map(c =>
      c.id === categoryId ? { ...c, ...catPatch } : c,
    ),
    allocations: nextAllocations,
  });
}

export async function addLoanToLedger(loan) {
  const current = await loadLedgerState();
  if (!current) return null;
  const newLoan = { id: Date.now(), ...loan, createdAt: Date.now() };
  return saveLedgerState({
    ...current,
    loans: [newLoan, ...(current.loans || [])],
  });
}

export async function addFixedDepositToLedger(fd) {
  const current = await loadLedgerState();
  if (!current) return null;
  const newFd = { id: Date.now(), ...fd, createdAt: Date.now() };
  return saveLedgerState({
    ...current,
    fixedDeposits: [newFd, ...(current.fixedDeposits || [])],
  });
}

export async function getStoredMpin() {
  return AsyncStorage.getItem(KEYS.MPIN);
}

export async function setStoredMpin(pin) {
  const hashed = hashMpin(String(pin));
  const serialized = JSON.stringify(hashed);
  await AsyncStorage.setItem(KEYS.MPIN, serialized);
  await AsyncStorage.removeItem(KEYS.MPIN_LOCKOUT);
  return serialized;
}

export async function clearStoredMpin() {
  await AsyncStorage.multiRemove([KEYS.MPIN, KEYS.MPIN_LOCKOUT]);
}

export async function getMpinLockoutState() {
  const raw = await AsyncStorage.getItem(KEYS.MPIN_LOCKOUT);
  if (!raw) return { attempts: 0, lockoutLevel: 0, lockedUntilMs: 0 };
  try {
    const parsed = JSON.parse(raw);
    return {
      attempts: Number(parsed?.attempts) || 0,
      lockoutLevel: Number(parsed?.lockoutLevel) || 0,
      lockedUntilMs: Number(parsed?.lockedUntilMs) || 0,
    };
  } catch {
    return { attempts: 0, lockoutLevel: 0, lockedUntilMs: 0 };
  }
}

export async function saveMpinLockoutState({
  attempts,
  lockoutLevel = 0,
  lockedUntilMs,
}) {
  await AsyncStorage.setItem(
    KEYS.MPIN_LOCKOUT,
    JSON.stringify({
      attempts: Number(attempts) || 0,
      lockoutLevel: Number(lockoutLevel) || 0,
      lockedUntilMs: Number(lockedUntilMs) || 0,
    }),
  );
}

export async function clearMpinLockoutState() {
  await AsyncStorage.removeItem(KEYS.MPIN_LOCKOUT);
}

export async function upgradeLegacyMpinIfNeeded(pin, storedValue) {
  if (!isLegacyPlainMpin(storedValue)) return storedValue;
  return setStoredMpin(pin);
}

const MAX_MPIN_ATTEMPTS = 5;
let mpinCheckInFlight = false;

export async function verifyMpinWithLockout(pin, expectedPin, nowMs = Date.now()) {
  if (mpinCheckInFlight) {
    return {
      ok: false,
      lockedOut: false,
      busy: true,
      secondsLeft: 0,
      errorMessage: 'Checking MPIN...',
    };
  }
  mpinCheckInFlight = true;
  try {
    const state = await getMpinLockoutState();
    if (state.lockedUntilMs > nowMs) {
      const secondsLeft = Math.max(1, Math.ceil((state.lockedUntilMs - nowMs) / 1000));
      return {
        ok: false,
        lockedOut: true,
        secondsLeft,
        lockoutLevel: state.lockoutLevel,
        errorMessage: `Too many attempts. Try again in ${secondsLeft}s.`,
      };
    }

    if (verifyMpinHash(pin, expectedPin)) {
      await clearMpinLockoutState();
      await upgradeLegacyMpinIfNeeded(pin, expectedPin);
      return { ok: true, lockedOut: false, secondsLeft: 0, errorMessage: null };
    }

    const nextAttempts = state.attempts + 1;
    if (nextAttempts >= MAX_MPIN_ATTEMPTS) {
      const delayMs = getLockoutDelayMs(state.lockoutLevel);
      const nextLevel = state.lockoutLevel + 1;
      const until = nowMs + delayMs;
      await saveMpinLockoutState({
        attempts: 0,
        lockoutLevel: nextLevel,
        lockedUntilMs: until,
      });
      const secondsLeft = Math.ceil(delayMs / 1000);
      return {
        ok: false,
        lockedOut: true,
        secondsLeft,
        lockoutLevel: nextLevel,
        errorMessage: `Too many attempts. Locked for ${secondsLeft}s.`,
      };
    }

    await saveMpinLockoutState({
      attempts: nextAttempts,
      lockoutLevel: state.lockoutLevel,
      lockedUntilMs: 0,
    });
    return {
      ok: false,
      lockedOut: false,
      secondsLeft: 0,
      attemptsLeft: MAX_MPIN_ATTEMPTS - nextAttempts,
      errorMessage: `Incorrect MPIN (${MAX_MPIN_ATTEMPTS - nextAttempts} tries left)`,
    };
  } finally {
    mpinCheckInFlight = false;
  }
}

export async function exportLedgerBackupJson() {
  const state = await loadLedgerState();
  if (!state) return '';
  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: Date.now(),
      app: 'TapLedger-RN',
      data: state,
    },
    null,
    2,
  );
}

export function validateLedgerBackupJson(rawJson) {
  if (!rawJson || typeof rawJson !== 'string') {
    throw new Error('Backup content is empty.');
  }
  if (rawJson.length > 5 * 1024 * 1024) {
    throw new Error('Backup file is too large (max 5 MB).');
  }
  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON syntax in backup file.');
  }
  const data = parsed?.data || parsed;
  if (!data || typeof data !== 'object' || !Array.isArray(data.accounts)) {
    throw new Error('Invalid TapLedger backup: missing accounts list.');
  }
  if (data.accounts.length === 0) {
    throw new Error('Backup contains no accounts.');
  }
  const accountIds = new Set();
  for (const acc of data.accounts) {
    if (!acc || typeof acc.name !== 'string' || !acc.name.trim()) {
      throw new Error('Invalid account entry in backup.');
    }
    if (acc.id !== undefined) {
      if (accountIds.has(acc.id)) {
        throw new Error(`Duplicate account ID (${acc.id}) in backup.`);
      }
      accountIds.add(acc.id);
    }
    if (
      acc.openingBalancePaise !== undefined &&
      !Number.isFinite(acc.openingBalancePaise)
    ) {
      throw new Error(`Invalid balance for account "${acc.name}".`);
    }
  }
  if (
    data.incomePaise !== undefined &&
    (!Number.isFinite(data.incomePaise) || data.incomePaise < 0)
  ) {
    throw new Error('Invalid monthly income amount in backup.');
  }
  const transactions = data.transactions || [];
  if (!Array.isArray(transactions)) {
    throw new Error('Invalid transactions list in backup.');
  }
  for (const tx of transactions) {
    if (
      !tx ||
      !Number.isFinite(tx.amountPaise) ||
      tx.amountPaise < 0 ||
      !['EXPENSE', 'INCOME', 'TRANSFER'].includes(tx.kind)
    ) {
      throw new Error('Backup contains an invalid transaction record.');
    }
    if (accountIds.size > 0 && tx.accountId != null && !accountIds.has(tx.accountId)) {
      throw new Error(`Transaction references unknown account ID (${tx.accountId}).`);
    }
  }
  if (data.categories !== undefined && !Array.isArray(data.categories)) {
    throw new Error('Invalid categories list in backup.');
  }
  return {
    data,
    summary: {
      accountsCount: data.accounts.length,
      transactionsCount: transactions.length,
      categoriesCount: Array.isArray(data.categories)
        ? data.categories.length
        : DEFAULT_CATEGORIES.length,
    },
  };
}

export async function restoreLedgerBackupJson(rawJson) {
  const { data } = validateLedgerBackupJson(rawJson);
  const previous = await loadLedgerState();
  if (previous) {
    await AsyncStorage.setItem(KEYS.RESTORE_SNAPSHOT, JSON.stringify(previous));
  } else {
    await AsyncStorage.removeItem(KEYS.RESTORE_SNAPSHOT);
  }
  await saveLedgerState({
    incomePaise: data.incomePaise || 0,
    accounts: data.accounts || [],
    allocations: data.allocations || {},
    categories:
      Array.isArray(data.categories) && data.categories.length > 0
        ? data.categories
        : DEFAULT_CATEGORIES.map(c => ({ ...c })),
    transactions: data.transactions || [],
    merchantRules: data.merchantRules || [],
    commitments: data.commitments || [],
    loans: data.loans || [],
    fixedDeposits: data.fixedDeposits || [],
    closedPeriods: data.closedPeriods || [],
    playfulMode: data.playfulMode !== undefined ? Boolean(data.playfulMode) : true,
    onboardedAt: data.onboardedAt || Date.now(),
  });
  await AsyncStorage.setItem(KEYS.ONBOARDING_DONE, 'true');
  return loadLedgerState();
}

export async function hasRestoreSnapshot() {
  const raw = await AsyncStorage.getItem(KEYS.RESTORE_SNAPSHOT);
  return Boolean(raw);
}

export async function undoLastRestore() {
  const raw = await AsyncStorage.getItem(KEYS.RESTORE_SNAPSHOT);
  if (!raw) return null;
  const previous = JSON.parse(raw);
  await saveLedgerState(previous);
  await AsyncStorage.removeItem(KEYS.RESTORE_SNAPSHOT);
  return loadLedgerState();
}

export async function setPlayfulModeInLedger(enabled) {
  const current = await loadLedgerState();
  if (!current) return null;
  return saveLedgerState({
    ...current,
    playfulMode: Boolean(enabled),
  });
}

export async function resetOnboardingState() {
  await AsyncStorage.multiRemove([
    KEYS.ONBOARDING_DONE,
    KEYS.LEDGER_STATE,
    KEYS.MPIN,
    KEYS.MPIN_LOCKOUT,
    KEYS.RESTORE_SNAPSHOT,
  ]);
}
