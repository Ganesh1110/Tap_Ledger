import React, { useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Wallet,
} from 'lucide-react-native';
import { EmptyState, ProgressTrack, SectionHeader, SemanticBadge } from '../components';
import { BudgetBucket } from '../data/referenceCategories';
import BuddyMoodCard, { getPaceMood, PaceEmblem } from '../ui/BuddyMoodCard';
import Card from '../ui/Card';
import { CategoryIcon } from '../ui/CategoryIcon';
import { ReceiptEmptyIllustration } from '../ui/Illustrations';
import MoneyText from '../ui/MoneyText';
import ProgressRing from '../ui/ProgressRing';
import { TAB_BAR_SPACE, useTheme } from '../ui/theme';
import {
  computeAccountBalances,
  computeMonthlySummary,
  computeNetWorth,
} from '../utils/budgetCalculator';
import {
  formatIstDate,
  getIstDateParts,
  getIstTodayParts,
  MONTH_FULL,
} from '../utils/istDate';

function getGreeting() {
  const { hours } = getIstTodayParts();
  if (hours < 12) return 'Good morning';
  if (hours < 17) return 'Good afternoon';
  return 'Good evening';
}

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
  const { colors, radius, space, type, font } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, radius, space, font),
    [colors, radius, space, font],
  );

  const accountSummaries = useMemo(
    () => computeAccountBalances(ledgerState.accounts, ledgerState.transactions),
    [ledgerState.accounts, ledgerState.transactions],
  );
  const netWorth = useMemo(() => computeNetWorth(accountSummaries), [accountSummaries]);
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
  const categoryMap = useMemo(
    () => Object.fromEntries((ledgerState.categories || []).map(c => [c.id, c])),
    [ledgerState.categories],
  );

  const { monthIncomePaise, prevIncomePaise, prevExpensePaise } = useMemo(() => {
    const prevMonth = selectedMonth === 1 ? 12 : selectedMonth - 1;
    const prevYear = selectedMonth === 1 ? selectedYear - 1 : selectedYear;
    let curInc = 0;
    let pInc = 0;
    let pExp = 0;
    for (const tx of ledgerState.transactions || []) {
      if (tx.status === 'IGNORED' || tx.status === 'PENDING') continue;
      const p = getIstDateParts(tx.occurredAt || tx.createdAt);
      const isIncome = tx.kind === 'INCOME' || tx.direction === 'IN';
      if (p.year === selectedYear && p.month === selectedMonth && isIncome) {
        curInc += tx.amountPaise || 0;
      } else if (p.year === prevYear && p.month === prevMonth) {
        if (isIncome) pInc += tx.amountPaise || 0;
        else if (tx.kind === 'EXPENSE') pExp += tx.amountPaise || 0;
      }
    }
    return {
      monthIncomePaise: curInc > 0 ? curInc : ledgerState.incomePaise || 0,
      prevIncomePaise: pInc,
      prevExpensePaise: pExp,
    };
  }, [ledgerState.transactions, ledgerState.incomePaise, selectedYear, selectedMonth]);

  const spendRatio =
    summary.nonSavingsBudgetPaise > 0
      ? summary.totalSpentPaise / summary.nonSavingsBudgetPaise
      : 0;
  const ringColor =
    summary.remainingSpendBudgetPaise < 0
      ? colors.expense
      : spendRatio >= 0.8
      ? colors.warning
      : colors.primary;

  const spendStatus =
    summary.remainingSpendBudgetPaise < 0
      ? 'OVER'
      : spendRatio >= 0.8
      ? 'WARNING'
      : 'ON_TRACK';

  const savingsBucket = summary.bucketSummaries[BudgetBucket.SAVINGS] || {
    budgetedPaise: 0,
    spentPaise: 0,
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      {/* Greeting & Month Switcher */}
      <View style={styles.headerRow}>
        <View>
          <Text style={[type.label, { color: colors.textMuted }]}>
            {MONTH_FULL[selectedMonth - 1]} {selectedYear}
          </Text>
          <Text style={[type.display, { color: colors.text, fontSize: 28 }]}>
            {getGreeting()}
          </Text>
        </View>

        <View style={styles.headerActions}>
          <Pressable onPress={onTogglePrivacy} style={styles.privacyBtn} hitSlop={8}>
            {isPrivacy ? (
              <EyeOff size={18} color={colors.primary} />
            ) : (
              <Eye size={18} color={colors.textMuted} />
            )}
          </Pressable>
          {ledgerState.playfulMode ? (
            <PaceEmblem
              mood={getPaceMood({
                incomePaise: monthIncomePaise,
                expensePaise: summary.totalSpentPaise,
                dailySafePaise: summary.safeDailyPaise,
              })}
              size={40}
            />
          ) : null}
        </View>
      </View>

      {/* Optional Buddy Mood Card */}
      {ledgerState.playfulMode && (
        <BuddyMoodCard
          incomePaise={monthIncomePaise}
          expensePaise={summary.totalSpentPaise}
          dailySafePaise={summary.safeDailyPaise}
          onPress={onOpenBudgets}
        />
      )}

      {/* Month Switcher Pill */}
      <View style={styles.monthPillRow}>
        <View style={styles.monthPill}>
          <Pressable onPress={onPrevMonth} style={styles.iconBtn} hitSlop={6}>
            <ChevronLeft size={16} color={colors.text} />
          </Pressable>
          <Text style={[type.body, { color: colors.text, fontFamily: font.semibold }]}>
            {MONTH_FULL[selectedMonth - 1]} {selectedYear}
          </Text>
          <Pressable onPress={onNextMonth} style={styles.iconBtn} hitSlop={6}>
            <ChevronRight size={16} color={colors.text} />
          </Pressable>
        </View>
      </View>

      {/* Side-by-Side Income vs Expense Summary */}
      <View style={styles.summaryPair}>
        <Card style={styles.summaryHalf}>
          <Text style={[type.label, { color: colors.textMuted }]}>INCOME</Text>
          <MoneyText
            paise={monthIncomePaise}
            masked={isPrivacy}
            showPaise={false}
            style={[type.title, { color: colors.income, marginTop: 4 }]}
          />
          <Text style={[type.caption, { color: colors.textMuted, marginTop: 4 }]}>
            {prevIncomePaise > 0
              ? `${monthIncomePaise >= prevIncomePaise ? '↑' : '↓'} ${Math.abs(
                  Math.round(((monthIncomePaise - prevIncomePaise) / prevIncomePaise) * 100),
                )}% vs last mo`
              : 'Monthly baseline'}
          </Text>
        </Card>

        <Card style={styles.summaryHalf}>
          <Text style={[type.label, { color: colors.textMuted }]}>EXPENSE</Text>
          <MoneyText
            paise={summary.totalSpentPaise}
            masked={isPrivacy}
            showPaise={false}
            style={[type.title, { color: colors.expense, marginTop: 4 }]}
          />
          <Text style={[type.caption, { color: colors.textMuted, marginTop: 4 }]}>
            {prevExpensePaise > 0
              ? `${summary.totalSpentPaise >= prevExpensePaise ? '↑' : '↓'} ${Math.abs(
                  Math.round(((summary.totalSpentPaise - prevExpensePaise) / prevExpensePaise) * 100),
                )}% vs last mo`
              : `${summary.daysRemaining} days left`}
          </Text>
        </Card>
      </View>

      {/* Hero Card: Safe to Spend Today Ring + Net Worth */}
      <Card>
        <View style={styles.heroRow}>
          <ProgressRing
            progress={1 - Math.min(1, spendRatio)}
            size={112}
            stroke={11}
            color={ringColor}
            track={colors.surfaceAlt}>
            <Text style={[type.label, { color: colors.textMuted, fontSize: 9.5 }]}>
              SAFE / DAY
            </Text>
            <MoneyText
              paise={summary.safeDailyPaise}
              masked={isPrivacy}
              showPaise={false}
              style={[type.heading, { color: colors.text, marginTop: 2 }]}
            />
          </ProgressRing>

          <View style={styles.heroRight}>
            <Text style={[type.label, { color: colors.textMuted }]}>Safe to spend today</Text>
            <MoneyText
              paise={summary.remainingSpendBudgetPaise}
              masked={isPrivacy}
              style={[
                type.title,
                {
                  color:
                    summary.remainingSpendBudgetPaise >= 0
                      ? colors.text
                      : colors.expense,
                  marginTop: 2,
                },
              ]}
            />
            <Text style={[type.caption, { color: colors.textMuted, marginBottom: 8 }]}>
              {summary.remainingSpendBudgetPaise >= 0
                ? `left across ${summary.daysRemaining} day(s)`
                : 'over monthly spend plan'}
            </Text>
            <SemanticBadge type={spendStatus} colors={colors} />
          </View>
        </View>

        <View style={styles.heroDivider} />

        <Pressable onPress={onOpenAccounts} style={styles.netWorthRow}>
          <View style={styles.netWorthLeft}>
            <View style={[styles.walletIcon, { backgroundColor: colors.primarySoft }]}>
              <Wallet size={16} color={colors.primary} />
            </View>
            <View>
              <Text style={[type.caption, { color: colors.textMuted }]}>
                Net Worth · {accountSummaries.length} Accounts
              </Text>
              <MoneyText
                paise={netWorth.netWorthPaise}
                masked={isPrivacy}
                style={[type.heading, { color: colors.text }]}
              />
            </View>
          </View>
          <ChevronRight size={18} color={colors.primary} />
        </Pressable>
      </Card>

      {/* Pending Inbox Alert */}
      {pendingCount > 0 && (
        <Pressable style={styles.pendingBanner} onPress={onOpenPendingInbox}>
          <Text style={styles.pendingTitle}>
            {pendingCount} transaction{pendingCount > 1 ? 's' : ''} awaiting review
          </Text>
          <Text style={styles.pendingAction}>Review ›</Text>
        </Pressable>
      )}

      {/* 50 / 30 / 20 Bucket Summary */}
      <Card>
        <SectionHeader
          title="Monthly Plan"
          actionLabel="Budgets ›"
          onAction={onOpenBudgets}
          colors={{ text: colors.text, primary: colors.primary }}
        />
        <View style={styles.bucketList}>
          {[
            { key: BudgetBucket.NEEDS, label: 'Needs', color: colors.needs },
            { key: BudgetBucket.WANTS, label: 'Wants', color: colors.wants },
            { key: BudgetBucket.SAVINGS, label: 'Savings', color: colors.savings },
          ].map(({ key, label, color }) => {
            const b = summary.bucketSummaries[key] || { budgetedPaise: 0, spentPaise: 0 };
            const pct =
              b.budgetedPaise > 0
                ? Math.min(100, Math.floor((b.spentPaise * 100) / b.budgetedPaise))
                : 0;
            return (
              <View key={key} style={styles.bucketBlock}>
                <View style={styles.rowBetween}>
                  <View style={styles.dotLabel}>
                    <View style={[styles.dot, { backgroundColor: color }]} />
                    <Text style={[type.body, { color: colors.text, fontFamily: font.semibold }]}>
                      {label}
                    </Text>
                  </View>
                  <View style={styles.amountInline}>
                    <MoneyText
                      paise={b.spentPaise}
                      masked={isPrivacy}
                      showPaise={false}
                      style={[type.caption, { color: colors.text, fontFamily: font.bold }]}
                    />
                    <Text style={[type.caption, { color: colors.textMuted }]}> / </Text>
                    <MoneyText
                      paise={b.budgetedPaise}
                      masked={isPrivacy}
                      showPaise={false}
                      style={[type.caption, { color: colors.textMuted }]}
                    />
                  </View>
                </View>
                <ProgressTrack percent={pct} color={color} trackColor={colors.surfaceAlt} />
              </View>
            );
          })}
        </View>
      </Card>

      {/* Recent Activity */}
      <Card>
        <SectionHeader
          title="Recent Activity"
          actionLabel={recentTxs.length > 0 ? 'See all ›' : undefined}
          onAction={onOpenActivity}
          colors={{ text: colors.text, primary: colors.primary }}
        />
        {recentTxs.length === 0 ? (
          <EmptyState
            illustration={<ReceiptEmptyIllustration size={84} />}
            title="No entries yet"
            subtitle="Tap the + button below to record an expense, income, or transfer."
            actionLabel="Log First Entry"
            onAction={onOpenManualEntry}
            colors={{
              text: colors.text,
              textMuted: colors.textMuted,
              primary: colors.primary,
              onPrimary: colors.onPrimary,
              surfaceContainer: colors.surfaceAlt,
            }}
          />
        ) : (
          recentTxs.map((tx, idx) => {
            const isIncome = tx.direction === 'IN' || tx.kind === 'INCOME';
            const isTransfer = tx.kind === 'TRANSFER';
            const badgeBg = isTransfer
              ? colors.transferSoft
              : isIncome
              ? colors.incomeSoft
              : colors.expenseSoft;
            const badgeFg = isTransfer
              ? colors.transfer
              : isIncome
              ? colors.income
              : colors.expense;
            const accLabel = isTransfer
              ? `${accountMap[tx.accountId] || 'From'} → ${accountMap[tx.toAccountId] || 'To'}`
              : accountMap[tx.accountId] || 'Account';

            return (
              <View
                key={tx.id}
                style={[
                  styles.txRow,
                  idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                ]}>
                <CategoryIcon
                  category={categoryMap[tx.categoryId]}
                  kind={isIncome ? 'INCOME' : tx.kind}
                  size={36}
                />
                <View style={styles.flex1}>
                  <Text style={[type.body, { color: colors.text, fontFamily: font.semibold }]}>
                    {tx.merchant || 'Entry'}
                  </Text>
                  <Text style={[type.caption, { color: colors.textMuted }]}>
                    {accLabel} · {formatIstDate(tx.occurredAt || tx.createdAt)}
                  </Text>
                </View>
                <MoneyText
                  paise={isIncome ? tx.amountPaise : isTransfer ? tx.amountPaise : -tx.amountPaise}
                  showSign={!isTransfer}
                  masked={isPrivacy}
                  style={[type.body, { color: badgeFg, fontFamily: font.bold }]}
                />
              </View>
            );
          })
        )}
      </Card>
    </ScrollView>
  );
}

const createStyles = (colors, radius, space, font) =>
  StyleSheet.create({
    flex1: { flex: 1, paddingRight: 8 },
    container: { flex: 1, backgroundColor: colors.bg },
    content: { padding: space.lg, paddingBottom: TAB_BAR_SPACE, gap: space.lg },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    monthPillRow: { flexDirection: 'row', alignItems: 'center' },
    monthPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      borderRadius: radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: colors.border,
    },
    summaryPair: { flexDirection: 'row', gap: space.md },
    summaryHalf: { flex: 1, padding: space.md },
    monthSwitcher: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
    iconBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    privacyBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
    heroRight: { flex: 1 },
    heroDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginVertical: space.md,
    },
    netWorthRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    netWorthLeft: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    walletIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    companionCard: {
      backgroundColor: colors.companionBg,
      borderRadius: radius.md,
      padding: space.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
    },
    companionIcon: { fontSize: 22 },
    companionTitle: { color: colors.companionText, fontSize: 12, fontFamily: font.bold },
    companionText: { color: colors.companionText, fontSize: 13, fontFamily: font.medium },
    pendingBanner: {
      backgroundColor: colors.warningSoft,
      borderRadius: radius.md,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    pendingTitle: { color: colors.text, fontSize: 13, fontFamily: font.bold },
    pendingAction: { color: colors.warning, fontSize: 13, fontFamily: font.extrabold },
    bucketList: { gap: space.md, marginTop: space.md },
    bucketBlock: { gap: 6 },
    rowBetween: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    dotLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    dot: { width: 9, height: 9, borderRadius: 5 },
    amountInline: { flexDirection: 'row', alignItems: 'center' },
    txRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingVertical: 10,
    },
    txAvatar: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
