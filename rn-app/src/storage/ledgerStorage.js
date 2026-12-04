import AsyncStorage from '@react-native-async-storage/async-storage';
import { AdvancePolicy, DEFAULT_CATEGORIES } from '../data/referenceCategories';

const KEYS = {
  ONBOARDING_DONE: '@tapledger/onboarding_done',
  LEDGER_STATE: '@tapledger/ledger_state',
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
    closedPeriods: [],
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
    closedPeriods: parsed.closedPeriods || [],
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
    advancePolicy,
    sortOrder: nextOrder,
    isActive: true,
  };
  return saveLedgerState({
    ...current,
    categories: [...current.categories, newCategory],
    allocations: {
      ...current.allocations,
      [nextId]: current.allocations[nextId] || 0,
    },
  });
}

export async function updateCategoryInLedger(categoryId, patch) {
  const current = await loadLedgerState();
  if (!current) return null;
  return saveLedgerState({
    ...current,
    categories: current.categories.map(c =>
      c.id === categoryId ? { ...c, ...patch } : c,
    ),
  });
}

export async function resetOnboardingState() {
  await AsyncStorage.multiRemove([KEYS.ONBOARDING_DONE, KEYS.LEDGER_STATE]);
}
