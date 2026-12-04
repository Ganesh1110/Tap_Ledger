import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { BudgetBucket } from '../data/referenceCategories';
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import {
  computeAccountBalances,
  computeMonthlySummary,
  computeNetWorth,
} from '../utils/budgetCalculator';
import { formatPaiseToRupees } from '../utils/moneyFormatter';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function DashboardScreen({
  ledgerState,
  selectedYear,
  selectedMonth,
  isPrivacy,
  onPrevMonth,
  onNextMonth,
  onTogglePrivacy,
  onOpenManualEntry,
  onOpenCategories,
  onOpenPendingInbox,
  onOpenStatementImport,
  onOpenMerchantRules,
  onOpenLoansAndFds,
  onOpenBackupRestore,
  onOpenMpinSettings,
  onOpenDiagnostics,
  onOpenAiAssistant,
  onResetOnboarding,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [showTools, setShowTools] = useState(false);

  const pendingCount = useMemo(
    () => (ledgerState.transactions || []).filter(t => t.status === 'PENDING').length,
    [ledgerState.transactions],
  );

  const accountSummaries = useMemo(
    () => computeAccountBalances(ledgerState.accounts, ledgerState.transactions),
    [ledgerState.accounts, ledgerState.transactions],
  );
  const netWorth = useMemo(
    () => computeNetWorth(accountSummaries),
    [accountSummaries],
  );
  const summary = useMemo(
    () =>
      computeMonthlySummary({
        year: selectedYear,
        month: selectedMonth,
        incomePaise: ledgerState.incomePaise,
        allocations: ledgerState.allocations,
        categories: ledgerState.categories,
        transactions: ledgerState.transactions,
      }),
    [selectedYear, selectedMonth, ledgerState],
  );

  const mask = paise => (isPrivacy ? '₹ ••••••' : formatPaiseToRupees(paise));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      {/* Month Switcher & Top Controls */}
      <View style={styles.headerRow}>
        <View style={styles.monthSwitcher}>
          <Pressable onPress={onPrevMonth} style={styles.iconBtn}>
            <Text style={styles.iconBtnText}>‹</Text>
          </Pressable>
          <Text style={styles.monthTitle}>
            {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
          </Text>
          <Pressable onPress={onNextMonth} style={styles.iconBtn}>
            <Text style={styles.iconBtnText}>›</Text>
          </Pressable>
        </View>

        <View style={styles.headerActions}>
          <Pressable onPress={onTogglePrivacy} style={styles.pillBtn}>
            <Text style={styles.pillBtnText}>{isPrivacy ? 'Show' : 'Hide'}</Text>
          </Pressable>
          <Pressable onPress={() => setShowTools(true)} style={styles.pillBtn}>
            <Text style={styles.pillBtnText}>
              Tools{pendingCount > 0 ? ` (${pendingCount})` : ''}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Net Worth & Safe Daily Spend Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View>
            <Text style={styles.heroLabel}>Net Worth</Text>
            <Text style={styles.heroValue}>{mask(netWorth.netWorthPaise)}</Text>
          </View>
          <View style={styles.safePill}>
            <Text style={styles.safePillLabel}>Safe / Day</Text>
            <Text style={styles.safePillValue}>{mask(summary.safeDailyPaise)}</Text>
          </View>
        </View>

        <View style={styles.heroDivider} />

        <View style={styles.heroBottomRow}>
          <View>
            <Text style={styles.heroSubLabel}>Spent This Month</Text>
            <Text style={[styles.heroSubValue, { color: colors.expense }]}>
              {mask(summary.totalSpentPaise)}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.heroSubLabel}>
              {summary.remainingSpendBudgetPaise >= 0 ? 'Budget Left' : 'Over Budget'}
            </Text>
            <Text
              style={[
                styles.heroSubValue,
                {
                  color:
                    summary.remainingSpendBudgetPaise >= 0
                      ? colors.income
                      : colors.expense,
                },
              ]}>
              {mask(Math.abs(summary.remainingSpendBudgetPaise))}
            </Text>
          </View>
        </View>
      </View>

      {/* Quick Action */}
      <Pressable style={styles.addTxBtn} onPress={onOpenManualEntry}>
        <Text style={styles.addTxBtnText}>+ Log Expense / Income</Text>
      </Pressable>

      {/* 50 / 30 / 20 Bucket Breakdown */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>50 / 30 / 20 Buckets</Text>
        {[BudgetBucket.NEEDS, BudgetBucket.WANTS, BudgetBucket.SAVINGS].map(bucket => {
          const b = summary.bucketSummaries[bucket] || { budgetedPaise: 0, spentPaise: 0 };
          const pct =
            b.budgetedPaise > 0
              ? Math.min(100, Math.floor((b.spentPaise * 100) / b.budgetedPaise))
              : 0;
          const barColor =
            bucket === BudgetBucket.SAVINGS
              ? colors.income
              : pct >= 100
              ? colors.expense
              : pct >= 80
              ? colors.warning
              : colors.primary;
          return (
            <View key={bucket} style={styles.bucketBlock}>
              <View style={styles.rowBetween}>
                <Text style={styles.bucketName}>{bucket}</Text>
                <Text style={styles.bucketAmounts}>
                  {mask(b.spentPaise)} / {mask(b.budgetedPaise)}
                </Text>
              </View>
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    { width: `${pct}%`, backgroundColor: barColor },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>

      {/* Category Envelopes */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Category Envelopes</Text>
        {summary.categorySummaries.map(cat => {
          const pct = Math.min(100, cat.percentageUsed);
          const barColor = cat.isExceeded
            ? colors.expense
            : cat.isWarning
            ? colors.warning
            : colors.income;
          return (
            <View key={cat.id} style={styles.catRow}>
              <View style={styles.rowBetween}>
                <Text style={styles.catName}>{cat.name}</Text>
                <Text style={[styles.catPct, { color: barColor }]}>
                  {cat.percentageUsed}%
                </Text>
              </View>
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    { width: `${pct}%`, backgroundColor: barColor },
                  ]}
                />
              </View>
              <View style={styles.rowBetween}>
                <Text style={styles.catSub}>
                  {mask(cat.spentPaise)} / {mask(cat.budgetedPaise)}
                </Text>
                <Text
                  style={[
                    styles.catSub,
                    { color: cat.remainingPaise >= 0 ? colors.income : colors.expense },
                  ]}>
                  {cat.remainingPaise >= 0 ? 'Left: ' : 'Over: '}
                  {mask(Math.abs(cat.remainingPaise))}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      <Modal
        visible={showTools}
        transparent
        animationType="slide"
        onRequestClose={() => setShowTools(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setShowTools(false)}>
          <View style={styles.sheetCard}>
            <Text style={styles.sheetTitle}>TapLedger Tools</Text>
            {[
              {
                label: 'AI Financial Assistant',
                sub: 'Ask offline questions about net worth, forecast & spend',
                action: onOpenAiAssistant,
              },
              {
                label: `Pending Inbox${pendingCount > 0 ? ` (${pendingCount})` : ''}`,
                sub: 'Triage unclassified transactions into Needs / Wants / Savings',
                action: onOpenPendingInbox,
              },
              {
                label: 'Category Management',
                sub: 'Add, edit, archive categories & 50/30/20 buckets',
                action: onOpenCategories,
              },
              {
                label: 'Statement Importer (CSV)',
                sub: 'Import bank CSV rows into your ledger',
                action: onOpenStatementImport,
              },
              {
                label: 'Smart Merchant Rules',
                sub: 'Auto-categorize transactions by keyword',
                action: onOpenMerchantRules,
              },
              {
                label: 'Loans & Fixed Deposits',
                sub: 'Track EMIs and FD maturity projections',
                action: onOpenLoansAndFds,
              },
              {
                label: 'Backup & Restore (JSON)',
                sub: 'Export or restore full ledger backup',
                action: onOpenBackupRestore,
              },
              {
                label: 'App Lock (MPIN)',
                sub: 'Set or change 4-digit passcode lock',
                action: onOpenMpinSettings,
              },
              {
                label: 'Data Integrity & Diagnostics',
                sub: 'Verify account attribution & ledger checks',
                action: onOpenDiagnostics,
              },
              {
                label: 'Reset & Replay Onboarding',
                sub: 'Clear local state and restart setup',
                action: onResetOnboarding,
                danger: true,
              },
            ].map(item => (
              <Pressable
                key={item.label}
                style={styles.sheetRow}
                onPress={() => {
                  setShowTools(false);
                  item.action();
                }}>
                <Text
                  style={[
                    styles.sheetRowTitle,
                    item.danger && { color: colors.expense },
                  ]}>
                  {item.label}
                </Text>
                <Text style={styles.sheetRowSub}>{item.sub}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing.md, paddingBottom: 40, gap: Spacing.md },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    monthSwitcher: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    iconBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.surfaceContainer,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconBtnText: { color: colors.text, fontSize: 18, fontWeight: '700' },
    monthTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
    headerActions: { flexDirection: 'row', gap: 6 },
    pillBtn: {
      backgroundColor: colors.surfaceContainer,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.outline,
    },
    pillBtnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    heroCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      gap: Spacing.sm,
    },
    heroTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    heroLabel: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
    heroValue: { color: colors.text, fontSize: 26, fontWeight: '800', marginTop: 2 },
    safePill: {
      backgroundColor: colors.primaryContainer,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      alignItems: 'flex-end',
    },
    safePillLabel: { color: colors.onPrimaryContainer, fontSize: 11, fontWeight: '700' },
    safePillValue: { color: colors.onPrimaryContainer, fontSize: 15, fontWeight: '800' },
    heroDivider: { height: 1, backgroundColor: colors.outline },
    heroBottomRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    heroSubLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
    heroSubValue: { fontSize: 15, fontWeight: '700', marginTop: 2 },
    addTxBtn: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 13,
      alignItems: 'center',
    },
    addTxBtnText: { color: colors.onPrimary, fontSize: 15, fontWeight: '700' },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      gap: Spacing.sm,
    },
    sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    bucketBlock: { gap: 4 },
    rowBetween: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    bucketName: { color: colors.text, fontSize: 13, fontWeight: '700' },
    bucketAmounts: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
    track: {
      height: 7,
      backgroundColor: colors.surfaceContainerHigh,
      borderRadius: 4,
      overflow: 'hidden',
    },
    fill: { height: 7, borderRadius: 4 },
    catRow: { gap: 4, paddingVertical: 4 },
    catName: { color: colors.text, fontSize: 14, fontWeight: '600' },
    catPct: { fontSize: 12, fontWeight: '700' },
    catSub: { color: colors.textMuted, fontSize: 12, fontWeight: '500' },
    sheetBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      justifyContent: 'flex-end',
    },
    sheetCard: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: Spacing.lg,
      gap: Spacing.sm,
    },
    sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginBottom: 4 },
    sheetRow: {
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.outline,
      gap: 2,
    },
    sheetRowTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
    sheetRowSub: { color: colors.textMuted, fontSize: 12 },
  });
