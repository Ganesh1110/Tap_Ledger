import React, { useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { ProgressTrack, SectionHeader, SemanticBadge } from '../components';
import { BudgetBucket } from '../data/referenceCategories';
import { DarkColors, LightColors, Radius, Spacing } from '../theme/colors';
import { computeMonthlySummary } from '../utils/budgetCalculator';
import { MONTH_FULL } from '../utils/istDate';
import { formatPaiseToRupees } from '../utils/moneyFormatter';

export default function BudgetsScreen({
  ledgerState,
  selectedYear,
  selectedMonth,
  isPrivacy,
  onOpenCategories,
  onOpenMonthClose,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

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

  const isClosed = (ledgerState.closedPeriods || []).some(
    p => p.year === selectedYear && p.month === selectedMonth,
  );

  const mask = paise => (isPrivacy ? '₹ ••••••' : formatPaiseToRupees(paise));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Budgets</Text>
          <Text style={styles.sub}>
            {MONTH_FULL[selectedMonth - 1]} {selectedYear}
            {isClosed ? ' · Closed' : ''}
          </Text>
        </View>
        <Pressable style={styles.pillBtn} onPress={onOpenCategories}>
          <Text style={styles.pillBtnText}>Categories</Text>
        </Pressable>
      </View>

      {/* Month Close & Budget Autopilot Banner */}
      <Pressable style={styles.closeCard} onPress={onOpenMonthClose}>
        <View style={styles.flex1}>
          <Text style={styles.closeTitle}>Month Close & Budget Autopilot</Text>
          <Text style={styles.closeSub}>
            {isClosed
              ? 'Period closed · view summary & trailing 3–6 mo suggestions'
              : 'Review surplus, apply 3–6 mo autopilot suggestions, or close period'}
          </Text>
        </View>
        <Text style={styles.closeArrow}>›</Text>
      </Pressable>

      {/* 50 / 30 / 20 Bucket Summary */}
      <View style={styles.card}>
        <SectionHeader title="50 / 30 / 20 Allocation" colors={colors} />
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
            <View key={bucket} style={styles.bucketRow}>
              <View style={styles.rowBetween}>
                <Text style={styles.bucketLabel}>{bucket}</Text>
                <Text style={styles.bucketMeta}>
                  {mask(b.spentPaise)} / {mask(b.budgetedPaise)} ({pct}%)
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

      {/* Category Envelopes */}
      <View style={styles.card}>
        <SectionHeader
          title="Category Envelopes"
          actionLabel="Edit ›"
          onAction={onOpenCategories}
          colors={colors}
        />
        {summary.categorySummaries.map((cat, idx) => {
          const semType = cat.isExceeded
            ? 'OVER'
            : cat.isWarning
            ? 'WARNING'
            : 'ON_TRACK';
          const barColor = cat.isExceeded
            ? colors.expense
            : cat.isWarning
            ? colors.warning
            : colors.income;
          return (
            <View
              key={cat.id}
              style={[styles.catRow, idx > 0 && styles.catDivider]}>
              <View style={styles.rowBetween}>
                <Text style={styles.catName}>{cat.name}</Text>
                <SemanticBadge type={semType} label={`${cat.percentageUsed}%`} colors={colors} />
              </View>
              <ProgressTrack
                percent={cat.percentageUsed}
                color={barColor}
                trackColor={colors.surfaceContainerHigh}
              />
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
    </ScrollView>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    flex1: { flex: 1, paddingRight: 8 },
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing.md, paddingBottom: 96, gap: Spacing.md },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    title: { color: colors.text, fontSize: 22, fontWeight: '800' },
    sub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    pillBtn: {
      backgroundColor: colors.surfaceContainer,
      borderWidth: 1,
      borderColor: colors.outline,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: Radius.pill,
    },
    pillBtnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    closeCard: {
      backgroundColor: colors.primaryContainer,
      borderRadius: Radius.lg,
      padding: Spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
    },
    closeTitle: { color: colors.onPrimaryContainer, fontSize: 15, fontWeight: '800' },
    closeSub: { color: colors.onPrimaryContainer, fontSize: 12, marginTop: 2 },
    closeArrow: { color: colors.onPrimaryContainer, fontSize: 22, fontWeight: '700' },
    card: {
      backgroundColor: colors.surface,
      borderRadius: Radius.lg,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      gap: Spacing.sm,
    },
    bucketRow: { gap: 4 },
    rowBetween: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    bucketLabel: { color: colors.text, fontSize: 13, fontWeight: '700' },
    bucketMeta: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
    catRow: { gap: 5, paddingVertical: 6 },
    catDivider: { borderTopWidth: 1, borderTopColor: colors.outline },
    catName: { color: colors.text, fontSize: 14, fontWeight: '700' },
    catSub: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  });
