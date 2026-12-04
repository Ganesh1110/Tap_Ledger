import React, { useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import {
  EmptyState,
  ProgressTrack,
  SectionHeader,
  SemanticBadge,
} from '../components';
import { BudgetBucket } from '../data/referenceCategories';
import { DarkColors, LightColors, Radius, Spacing } from '../theme/colors';
import {
  computeAccountBalances,
  computeMonthlySummary,
  computeNetWorth,
} from '../utils/budgetCalculator';
import { formatIstDate, MONTH_FULL } from '../utils/istDate';
import { formatPaiseToRupees } from '../utils/moneyFormatter';

export default function DashboardScreen({
  ledgerState,
  selectedYear,
  selectedMonth,
  isPrivacy,
  onPrevMonth,
  onNextMonth,
  onTogglePrivacy,
  onOpenAccounts,
  onOpenActivity,
  onOpenBudgets,
  onOpenPendingInbox,
  onOpenManualEntry,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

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

  const pendingCount = useMemo(
    () => (ledgerState.transactions || []).filter(t => t.status === 'PENDING').length,
    [ledgerState.transactions],
  );

  const recentTxs = useMemo(
    () =>
      (ledgerState.transactions || [])
        .filter(t => t.status !== 'IGNORED')
        .slice(0, 5),
    [ledgerState.transactions],
  );

  const accountMap = useMemo(
    () => Object.fromEntries((ledgerState.accounts || []).map(a => [a.id, a.name])),
    [ledgerState.accounts],
  );

  const mask = paise => (isPrivacy ? '₹ ••••••' : formatPaiseToRupees(paise));

  const spendStatus =
    summary.remainingSpendBudgetPaise < 0
      ? 'OVER'
      : summary.nonSavingsBudgetPaise > 0 &&
        summary.totalSpentPaise * 100 >= summary.nonSavingsBudgetPaise * 80
      ? 'WARNING'
      : 'ON_TRACK';

  const savingsBucket = summary.bucketSummaries[BudgetBucket.SAVINGS] || {
    budgetedPaise: 0,
    spentPaise: 0,
  };
  const companionMessage =
    summary.remainingSpendBudgetPaise >= 0 && summary.safeDailyPaise > 0
      ? `Right on pace — ${mask(summary.safeDailyPaise)}/day safe to spend today.`
      : savingsBucket.spentPaise > 0
      ? `You've set aside ${mask(savingsBucket.spentPaise)} toward Savings this month.`
      : 'Keep daily spending steady to protect your Savings goal.';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      {/* Month Switcher & Privacy */}
      <View style={styles.headerRow}>
        <View style={styles.monthSwitcher}>
          <Pressable onPress={onPrevMonth} style={styles.iconBtn} hitSlop={6}>
            <Text style={styles.iconBtnText}>‹</Text>
          </Pressable>
          <Text style={styles.monthTitle}>
            {MONTH_FULL[selectedMonth - 1]} {selectedYear}
          </Text>
          <Pressable onPress={onNextMonth} style={styles.iconBtn} hitSlop={6}>
            <Text style={styles.iconBtnText}>›</Text>
          </Pressable>
        </View>

        <Pressable onPress={onTogglePrivacy} style={styles.pillBtn}>
          <Text style={styles.pillBtnText}>{isPrivacy ? 'Show' : 'Hide'}</Text>
        </Pressable>
      </View>

      {/* Net Worth & Safe Daily Spend Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <Pressable onPress={onOpenAccounts} style={styles.flex1}>
            <Text style={styles.heroLabel}>Net Worth · {accountSummaries.length} Accounts ›</Text>
            <Text style={styles.heroValue}>{mask(netWorth.netWorthPaise)}</Text>
          </Pressable>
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
          <View style={styles.alignEnd}>
            <SemanticBadge type={spendStatus} colors={colors} />
            <Text
              style={[
                styles.heroSubValue,
                {
                  color:
                    summary.remainingSpendBudgetPaise >= 0
                      ? colors.income
                      : colors.expense,
                  marginTop: 4,
                },
              ]}>
              {summary.remainingSpendBudgetPaise >= 0 ? 'Left: ' : 'Over: '}
              {mask(Math.abs(summary.remainingSpendBudgetPaise))}
            </Text>
          </View>
        </View>
      </View>

      {/* Optional Money Meow Savings Companion */}
      {ledgerState.playfulMode && (
        <View style={styles.companionCard}>
          <Text style={styles.companionIcon}>🐾</Text>
          <View style={styles.flex1}>
            <Text style={styles.companionTitle}>Money Meow · Savings Pace</Text>
            <Text style={styles.companionText}>{companionMessage}</Text>
          </View>
        </View>
      )}

      {/* Pending Inbox Alert */}
      {pendingCount > 0 && (
        <Pressable style={styles.pendingBanner} onPress={onOpenPendingInbox}>
          <Text style={styles.pendingTitle}>
            {pendingCount} transaction{pendingCount > 1 ? 's' : ''} awaiting triage
          </Text>
          <Text style={styles.pendingAction}>Review ›</Text>
        </Pressable>
      )}

      {/* 50 / 30 / 20 Bucket Overview */}
      <View style={styles.card}>
        <SectionHeader
          title="50 / 30 / 20 Buckets"
          actionLabel="Manage ›"
          onAction={onOpenBudgets}
          colors={colors}
        />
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
              <ProgressTrack
                percent={pct}
                color={barColor}
                trackColor={colors.surfaceContainerHigh}
              />
            </View>
          );
        })}
      </View>

      {/* Recent Activity */}
      <View style={styles.card}>
        <SectionHeader
          title="Recent Activity"
          actionLabel={recentTxs.length > 0 ? 'See all ›' : undefined}
          onAction={onOpenActivity}
          colors={colors}
        />
        {recentTxs.length === 0 ? (
          <EmptyState
            icon="+"
            title="No entries yet"
            subtitle="Tap the + button below to record an expense, income, or transfer."
            actionLabel="Log First Entry"
            onAction={onOpenManualEntry}
            colors={colors}
          />
        ) : (
          recentTxs.map((tx, idx) => {
            const semType =
              tx.kind === 'TRANSFER'
                ? 'TRANSFER'
                : tx.direction === 'IN' || tx.kind === 'INCOME'
                ? 'INCOME'
                : 'EXPENSE';
            const accLabel =
              tx.kind === 'TRANSFER'
                ? `${accountMap[tx.accountId] || 'From'} → ${accountMap[tx.toAccountId] || 'To'}`
                : accountMap[tx.accountId] || 'Account';

            return (
              <View
                key={tx.id}
                style={[styles.txRow, idx > 0 && styles.txDivider]}>
                <View style={styles.flex1}>
                  <Text style={styles.txMerchant}>{tx.merchant || 'Entry'}</Text>
                  <Text style={styles.txMeta}>
                    {accLabel} · {formatIstDate(tx.occurredAt || tx.createdAt)}
                  </Text>
                </View>
                <View style={styles.alignEnd}>
                  <SemanticBadge type={semType} colors={colors} />
                  <Text
                    style={[
                      styles.txAmount,
                      {
                        color:
                          semType === 'INCOME'
                            ? colors.income
                            : semType === 'TRANSFER'
                            ? colors.transfer
                            : colors.expense,
                      },
                    ]}>
                    {isPrivacy ? '₹ ••••' : formatPaiseToRupees(tx.amountPaise)}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    flex1: { flex: 1, paddingRight: 8 },
    alignEnd: { alignItems: 'flex-end' },
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing.md, paddingBottom: 96, gap: Spacing.md },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    monthSwitcher: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    iconBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.surfaceContainer,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconBtnText: { color: colors.text, fontSize: 18, fontWeight: '700' },
    monthTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
    pillBtn: {
      backgroundColor: colors.surfaceContainer,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: Radius.pill,
      borderWidth: 1,
      borderColor: colors.outline,
    },
    pillBtnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    heroCard: {
      backgroundColor: colors.surface,
      borderRadius: Radius.xl,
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
    heroLabel: { color: colors.primary, fontSize: 13, fontWeight: '700' },
    heroValue: { color: colors.text, fontSize: 28, fontWeight: '800', marginTop: 2 },
    safePill: {
      backgroundColor: colors.primaryContainer,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: Radius.md,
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
    companionCard: {
      backgroundColor: colors.companionBg,
      borderRadius: Radius.lg,
      padding: Spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },
    companionIcon: { fontSize: 22 },
    companionTitle: { color: colors.companionText, fontSize: 12, fontWeight: '800' },
    companionText: { color: colors.companionText, fontSize: 13, fontWeight: '600' },
    pendingBanner: {
      backgroundColor: colors.warningContainer,
      borderRadius: Radius.md,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    pendingTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
    pendingAction: { color: colors.warning, fontSize: 13, fontWeight: '800' },
    card: {
      backgroundColor: colors.surface,
      borderRadius: Radius.lg,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      gap: Spacing.sm,
    },
    bucketBlock: { gap: 4 },
    rowBetween: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    bucketName: { color: colors.text, fontSize: 13, fontWeight: '700' },
    bucketAmounts: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
    txRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 8,
    },
    txDivider: { borderTopWidth: 1, borderTopColor: colors.outline },
    txMerchant: { color: colors.text, fontSize: 14, fontWeight: '700' },
    txMeta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    txAmount: { fontSize: 14, fontWeight: '800', marginTop: 3 },
  });
