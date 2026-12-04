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
import AccountsScreen from './src/screens/AccountsScreen';
import AiAssistantScreen from './src/screens/AiAssistantScreen';
import BackupRestoreScreen from './src/screens/BackupRestoreScreen';
import CategoryManagementScreen from './src/screens/CategoryManagementScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import DiagnosticsScreen from './src/screens/DiagnosticsScreen';
import InsightsScreen from './src/screens/InsightsScreen';
import LoansAndFdsScreen from './src/screens/LoansAndFdsScreen';
import ManualEntryModal from './src/screens/ManualEntryModal';
import MerchantRulesScreen from './src/screens/MerchantRulesScreen';
import MonthCloseScreen from './src/screens/MonthCloseScreen';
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
  setStoredMpin,
  updateCategoryInLedger,
} from './src/storage/ledgerStorage';
import { DarkColors, LightColors } from './src/theme/colors';

const TABS = [
  { key: 'home', label: 'Home' },
  { key: 'transactions', label: 'Txns' },
  { key: 'accounts', label: 'Accounts' },
  { key: 'insights', label: 'Insights' },
  { key: 'monthclose', label: 'Close' },
];

export default function App() {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;

  const now = new Date();
  const [loading, setLoading] = useState(true);
  const [onboarded, setOnboarded] = useState(false);
  const [ledgerState, setLedgerState] = useState(null);
  const [activeTab, setActiveTab] = useState('home');
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [isPrivacy, setIsPrivacy] = useState(false);
  const [showManualEntry, setShowManualEntry] = useState(false);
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
  };

  const handleReset = async () => {
    await resetOnboardingState();
    setLedgerState(null);
    setOnboarded(false);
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
    if (nextState) setLedgerState(nextState);
  };

  const handleAddAccount = async acc => {
    const nextState = await addAccountToLedger(acc);
    if (nextState) setLedgerState(nextState);
  };

  const handleAddCommitment = async commitment => {
    const nextState = await addCommitmentToLedger(commitment);
    if (nextState) setLedgerState(nextState);
  };

  const handleApplyAutopilot = async updatesMap => {
    const nextState = await applyAutopilotAllocationsInLedger(updatesMap);
    if (nextState) setLedgerState(nextState);
  };

  const handleCloseMonth = async payload => {
    const nextState = await closeMonthInLedger(payload);
    if (nextState) setLedgerState(nextState);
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
    if (nextState) setLedgerState(nextState);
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

  const handleSetMpin = async pin => {
    await setStoredMpin(pin);
    setStoredMpinState(pin);
  };

  const handleClearMpin = async () => {
    await clearStoredMpin();
    setStoredMpinState(null);
    setIsUnlocked(true);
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
            onOpenManualEntry={() => setShowManualEntry(true)}
            onOpenCategories={() => setShowCategories(true)}
            onOpenPendingInbox={() => setShowPendingInbox(true)}
            onOpenStatementImport={() => setShowStatementImport(true)}
            onOpenMerchantRules={() => setShowMerchantRules(true)}
            onOpenLoansAndFds={() => setShowLoansAndFds(true)}
            onOpenBackupRestore={() => setShowBackupRestore(true)}
            onOpenMpinSettings={() => setShowMpinSettings(true)}
            onOpenDiagnostics={() => setShowDiagnostics(true)}
            onOpenAiAssistant={() => setShowAiAssistant(true)}
            onResetOnboarding={handleReset}
          />
        )}
        {activeTab === 'transactions' && (
          <TransactionsScreen
            transactions={ledgerState.transactions}
            accounts={ledgerState.accounts}
            categories={ledgerState.categories}
            isPrivacy={isPrivacy}
            onOpenManualEntry={() => setShowManualEntry(true)}
          />
        )}
        {activeTab === 'accounts' && (
          <AccountsScreen
            accounts={ledgerState.accounts}
            transactions={ledgerState.transactions}
            isPrivacy={isPrivacy}
            onAddAccount={handleAddAccount}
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
        {activeTab === 'monthclose' && (
          <MonthCloseScreen
            ledgerState={ledgerState}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            isPrivacy={isPrivacy}
            onApplyAutopilot={handleApplyAutopilot}
            onCloseMonth={handleCloseMonth}
          />
        )}
      </View>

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
        onRestored={restoredState => setLedgerState(restoredState)}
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
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  tabItem: { flex: 1, alignItems: 'center' },
  tabIndicator: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 999,
  },
  tabLabel: { fontSize: 13, fontWeight: '700' },
});
