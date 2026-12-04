import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ToastBanner } from './src/components';
import AccountsScreen from './src/screens/AccountsScreen';
import AiAssistantScreen from './src/screens/AiAssistantScreen';
import BackupRestoreScreen from './src/screens/BackupRestoreScreen';
import BudgetsScreen from './src/screens/BudgetsScreen';
import CategoryManagementScreen from './src/screens/CategoryManagementScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import DiagnosticsScreen from './src/screens/DiagnosticsScreen';
import InsightsScreen from './src/screens/InsightsScreen';
import LoansAndFdsScreen from './src/screens/LoansAndFdsScreen';
import ManualEntryModal from './src/screens/ManualEntryModal';
import MerchantRulesScreen from './src/screens/MerchantRulesScreen';
import MonthCloseScreen from './src/screens/MonthCloseScreen';
import MoreScreen from './src/screens/MoreScreen';
import { MpinGate, MpinSettingsModal } from './src/screens/MpinLockScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import PendingInboxScreen from './src/screens/PendingInboxScreen';
import StatementImportScreen from './src/screens/StatementImportScreen';
import TransactionsScreen from './src/screens/TransactionsScreen';
import {
  addAccountToLedger,
  addCategoryToLedger,
  addCommitmentToLedger,
  addFixedDepositToLedger,
  addLoanToLedger,
  addMerchantRuleToLedger,
  addTransactionToLedger,
  applyAutopilotAllocationsInLedger,
  categorizePendingTransactionInLedger,
  clearStoredMpin,
  closeMonthInLedger,
  deleteMerchantRuleFromLedger,
  getStoredMpin,
  ignorePendingTransactionInLedger,
  importTransactionsToLedger,
  isOnboardingComplete,
  loadLedgerState,
  resetOnboardingState,
  setPlayfulModeInLedger,
  setStoredMpin,
  updateCategoryInLedger,
} from './src/storage/ledgerStorage';
import { DarkColors, LightColors, Radius } from './src/theme/colors';
import { getIstTodayParts } from './src/utils/istDate';

const TABS = [
  { key: 'home', label: 'Home' },
  { key: 'activity', label: 'Activity' },
  { key: 'budgets', label: 'Budgets' },
  { key: 'insights', label: 'Insights' },
  { key: 'more', label: 'More' },
];

export default function App() {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;

  const todayIst = getIstTodayParts();
  const [loading, setLoading] = useState(true);
  const [onboarded, setOnboarded] = useState(false);
  const [ledgerState, setLedgerState] = useState(null);
  const [activeTab, setActiveTab] = useState('home');
  const [selectedYear, setSelectedYear] = useState(todayIst.year);
  const [selectedMonth, setSelectedMonth] = useState(todayIst.month);
  const [isPrivacy, setIsPrivacy] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);

  const [showManualEntry, setShowManualEntry] = useState(false);
  const [showAccounts, setShowAccounts] = useState(false);
  const [showMonthClose, setShowMonthClose] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const [showPendingInbox, setShowPendingInbox] = useState(false);
  const [showStatementImport, setShowStatementImport] = useState(false);
  const [showMerchantRules, setShowMerchantRules] = useState(false);
  const [showLoansAndFds, setShowLoansAndFds] = useState(false);
  const [showBackupRestore, setShowBackupRestore] = useState(false);
  const [showMpinSettings, setShowMpinSettings] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [showAiAssistant, setShowAiAssistant] = useState(false);
  const [storedMpin, setStoredMpinState] = useState(null);
  const [isUnlocked, setIsUnlocked] = useState(true);

  const showToast = msg => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(prev => (prev === msg ? null : prev)), 2400);
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [done, pin] = await Promise.all([
          isOnboardingComplete(),
          getStoredMpin(),
        ]);
        if (mounted && pin) {
          setStoredMpinState(pin);
          setIsUnlocked(false);
        }
        if (done) {
          const state = await loadLedgerState();
          if (mounted && state) {
            setLedgerState(state);
            setOnboarded(true);
          }
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleOnboardingComplete = savedState => {
    setLedgerState(savedState);
    setOnboarded(true);
    setActiveTab('home');
    showToast('Setup complete');
  };

  const handleReset = async () => {
    await resetOnboardingState();
    setLedgerState(null);
    setOnboarded(false);
    setStoredMpinState(null);
    setIsUnlocked(true);
  };

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedYear(y => y - 1);
      setSelectedMonth(12);
    } else {
      setSelectedMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedYear(y => y + 1);
      setSelectedMonth(1);
    } else {
      setSelectedMonth(m => m + 1);
    }
  };

  const handleSaveTransaction = async tx => {
    const nextState = await addTransactionToLedger(tx);
    if (nextState) {
      setLedgerState(nextState);
      showToast(tx.kind === 'TRANSFER' ? 'Transfer recorded' : 'Entry saved');
    }
  };

  const handleAddAccount = async acc => {
    const nextState = await addAccountToLedger(acc);
    if (nextState) {
      setLedgerState(nextState);
      showToast('Account added');
    }
  };

  const handleAddCommitment = async commitment => {
    const nextState = await addCommitmentToLedger(commitment);
    if (nextState) {
      setLedgerState(nextState);
      showToast('Subscription added');
    }
  };

  const handleApplyAutopilot = async updatesMap => {
    const nextState = await applyAutopilotAllocationsInLedger(updatesMap);
    if (nextState) setLedgerState(nextState);
  };

  const handleCloseMonth = async payload => {
    const nextState = await closeMonthInLedger(payload);
    if (nextState) {
      setLedgerState(nextState);
      showToast('Period closed');
    }
  };

  const handleAddCategory = async category => {
    const nextState = await addCategoryToLedger(category);
    if (nextState) setLedgerState(nextState);
  };

  const handleUpdateCategory = async (categoryId, patch) => {
    const nextState = await updateCategoryInLedger(categoryId, patch);
    if (nextState) setLedgerState(nextState);
  };

  const handleImportTransactions = async rawTxs => {
    const nextState = await importTransactionsToLedger(rawTxs);
    if (nextState) setLedgerState(nextState);
  };

  const handleCategorizePending = async payload => {
    const nextState = await categorizePendingTransactionInLedger(payload);
    if (nextState) {
      setLedgerState(nextState);
      showToast('Categorized & rule saved');
    }
  };

  const handleIgnorePending = async txId => {
    const nextState = await ignorePendingTransactionInLedger(txId);
    if (nextState) setLedgerState(nextState);
  };

  const handleAddMerchantRule = async rule => {
    const nextState = await addMerchantRuleToLedger(rule);
    if (nextState) setLedgerState(nextState);
  };

  const handleDeleteMerchantRule = async ruleId => {
    const nextState = await deleteMerchantRuleFromLedger(ruleId);
    if (nextState) setLedgerState(nextState);
  };

  const handleAddLoan = async loan => {
    const nextState = await addLoanToLedger(loan);
    if (nextState) setLedgerState(nextState);
  };

  const handleAddFd = async fd => {
    const nextState = await addFixedDepositToLedger(fd);
    if (nextState) setLedgerState(nextState);
  };

  const handleTogglePlayful = async enabled => {
    const nextState = await setPlayfulModeInLedger(enabled);
    if (nextState) setLedgerState(nextState);
  };

  const handleSetMpin = async pin => {
    await setStoredMpin(pin);
    setStoredMpinState(pin);
    showToast('MPIN updated');
  };

  const handleClearMpin = async () => {
    await clearStoredMpin();
    setStoredMpinState(null);
    setIsUnlocked(true);
    showToast('MPIN disabled');
  };

  if (loading) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={[styles.center, { backgroundColor: colors.background }]}>
          <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
          <ActivityIndicator size="large" color={colors.primary} />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  if (!onboarded || !ledgerState) {
    return (
      <SafeAreaProvider>
        <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
        <OnboardingScreen onOnboardingComplete={handleOnboardingComplete} />
      </SafeAreaProvider>
    );
  }

  if (storedMpin && !isUnlocked) {
    return (
      <SafeAreaProvider>
        <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
        <MpinGate expectedPin={storedMpin} onUnlock={() => setIsUnlocked(true)} />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
        <View style={styles.body}>
          {activeTab === 'home' && (
            <DashboardScreen
              ledgerState={ledgerState}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              isPrivacy={isPrivacy}
              onPrevMonth={handlePrevMonth}
              onNextMonth={handleNextMonth}
              onTogglePrivacy={() => setIsPrivacy(p => !p)}
              onOpenAccounts={() => setShowAccounts(true)}
              onOpenActivity={() => setActiveTab('activity')}
              onOpenBudgets={() => setActiveTab('budgets')}
              onOpenPendingInbox={() => setShowPendingInbox(true)}
              onOpenManualEntry={() => setShowManualEntry(true)}
            />
          )}
          {activeTab === 'activity' && (
            <TransactionsScreen
              transactions={ledgerState.transactions}
              accounts={ledgerState.accounts}
              categories={ledgerState.categories}
              isPrivacy={isPrivacy}
              onOpenManualEntry={() => setShowManualEntry(true)}
              onOpenPendingInbox={() => setShowPendingInbox(true)}
              onOpenStatementImport={() => setShowStatementImport(true)}
            />
          )}
          {activeTab === 'budgets' && (
            <BudgetsScreen
              ledgerState={ledgerState}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              isPrivacy={isPrivacy}
              onOpenCategories={() => setShowCategories(true)}
              onOpenMonthClose={() => setShowMonthClose(true)}
            />
          )}
          {activeTab === 'insights' && (
            <InsightsScreen
              ledgerState={ledgerState}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              isPrivacy={isPrivacy}
              onAddCommitment={handleAddCommitment}
            />
          )}
          {activeTab === 'more' && (
            <MoreScreen
              ledgerState={ledgerState}
              hasMpin={Boolean(storedMpin)}
              onTogglePlayfulMode={handleTogglePlayful}
              onOpenAccounts={() => setShowAccounts(true)}
              onOpenLoansAndFds={() => setShowLoansAndFds(true)}
              onOpenPendingInbox={() => setShowPendingInbox(true)}
              onOpenStatementImport={() => setShowStatementImport(true)}
              onOpenMerchantRules={() => setShowMerchantRules(true)}
              onOpenAiAssistant={() => setShowAiAssistant(true)}
              onOpenMpinSettings={() => setShowMpinSettings(true)}
              onOpenBackupRestore={() => setShowBackupRestore(true)}
              onOpenDiagnostics={() => setShowDiagnostics(true)}
              onResetOnboarding={handleReset}
            />
          )}
        </View>

        {/* Persistent Quick-Add FAB */}
        <Pressable
          style={[styles.fab, { backgroundColor: colors.primary }]}
          onPress={() => setShowManualEntry(true)}>
          <Text style={[styles.fabText, { color: colors.onPrimary }]}>+</Text>
        </Pressable>

        <ToastBanner message={toastMsg} colors={colors} />

        <View
          style={[
            styles.tabBar,
            { backgroundColor: colors.surface, borderTopColor: colors.outline },
          ]}>
          {TABS.map(tab => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                style={styles.tabItem}
                onPress={() => setActiveTab(tab.key)}>
                <View
                  style={[
                    styles.tabIndicator,
                    active && { backgroundColor: colors.primaryContainer },
                  ]}>
                  <Text
                    style={[
                      styles.tabLabel,
                      { color: active ? colors.primary : colors.textMuted },
                    ]}>
                    {tab.label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <ManualEntryModal
          visible={showManualEntry}
          accounts={ledgerState.accounts}
          categories={ledgerState.categories}
          onClose={() => setShowManualEntry(false)}
          onSaveTransaction={handleSaveTransaction}
        />

        <AccountsScreen
          visible={showAccounts}
          accounts={ledgerState.accounts}
          transactions={ledgerState.transactions}
          isPrivacy={isPrivacy}
          onClose={() => setShowAccounts(false)}
          onAddAccount={handleAddAccount}
        />

        <MonthCloseScreen
          visible={showMonthClose}
          ledgerState={ledgerState}
          selectedYear={selectedYear}
          selectedMonth={selectedMonth}
          isPrivacy={isPrivacy}
          onClose={() => setShowMonthClose(false)}
          onApplyAutopilot={handleApplyAutopilot}
          onCloseMonth={handleCloseMonth}
        />

        <CategoryManagementScreen
          visible={showCategories}
          categories={ledgerState.categories}
          onClose={() => setShowCategories(false)}
          onAddCategory={handleAddCategory}
          onUpdateCategory={handleUpdateCategory}
        />

        <PendingInboxScreen
          visible={showPendingInbox}
          transactions={ledgerState.transactions}
          accounts={ledgerState.accounts}
          categories={ledgerState.categories}
          isPrivacy={isPrivacy}
          onClose={() => setShowPendingInbox(false)}
          onCategorizeBucket={handleCategorizePending}
          onIgnoreTransaction={handleIgnorePending}
        />

        <StatementImportScreen
          visible={showStatementImport}
          accounts={ledgerState.accounts}
          onClose={() => setShowStatementImport(false)}
          onImportTransactions={handleImportTransactions}
        />

        <MerchantRulesScreen
          visible={showMerchantRules}
          rules={ledgerState.merchantRules}
          categories={ledgerState.categories}
          onClose={() => setShowMerchantRules(false)}
          onAddRule={handleAddMerchantRule}
          onDeleteRule={handleDeleteMerchantRule}
        />

        <LoansAndFdsScreen
          visible={showLoansAndFds}
          loans={ledgerState.loans}
          fixedDeposits={ledgerState.fixedDeposits}
          isPrivacy={isPrivacy}
          onClose={() => setShowLoansAndFds(false)}
          onAddLoan={handleAddLoan}
          onAddFd={handleAddFd}
        />

        <BackupRestoreScreen
          visible={showBackupRestore}
          onClose={() => setShowBackupRestore(false)}
          onRestored={restoredState => {
            setLedgerState(restoredState);
            showToast('Backup restored');
          }}
        />

        <MpinSettingsModal
          visible={showMpinSettings}
          hasMpin={Boolean(storedMpin)}
          onClose={() => setShowMpinSettings(false)}
          onSetMpin={handleSetMpin}
          onClearMpin={handleClearMpin}
        />

        <DiagnosticsScreen
          visible={showDiagnostics}
          ledgerState={ledgerState}
          onClose={() => setShowDiagnostics(false)}
        />

        <AiAssistantScreen
          visible={showAiAssistant}
          ledgerState={ledgerState}
          selectedYear={selectedYear}
          selectedMonth={selectedMonth}
          onClose={() => setShowAiAssistant(false)}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 72,
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  fabText: { fontSize: 28, fontWeight: '700', lineHeight: 30 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  tabItem: { flex: 1, alignItems: 'center' },
  tabIndicator: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  tabLabel: { fontSize: 12, fontWeight: '700' },
});
