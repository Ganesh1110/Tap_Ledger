import AsyncStorage from '@react-native-async-storage/async-storage';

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
    transactions: [],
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
    transactions: parsed.transactions || [],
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
    ...tx,
    createdAt: Date.now(),
  };
  const nextState = {
    ...current,
    transactions: [newTx, ...current.transactions],
  };
  return saveLedgerState(nextState);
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

export async function resetOnboardingState() {
  await AsyncStorage.multiRemove([KEYS.ONBOARDING_DONE, KEYS.LEDGER_STATE]);
}
