import React, { useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SlidersHorizontal } from 'lucide-react-native';
import { ProgressTrack, SectionHeader, SemanticBadge } from '../components';
import { BudgetBucket } from '../data/referenceCategories';
import Card from '../ui/Card';
import { CategoryIcon } from '../ui/CategoryIcon';
import MoneyText from '../ui/MoneyText';
import ProgressRing from '../ui/ProgressRing';
import { TAB_BAR_SPACE, useTheme } from '../ui/theme';
import { computeMonthlySummary } from '../utils/budgetCalculator';
import { MONTH_FULL } from '../utils/istDate';

export default function BudgetsScreen({
  ledgerState,
  selectedYear,
  selectedMonth,
  isPrivacy,
  onOpenCategories,
  onOpenMonthClose,
}) {
  const { colors, radius, space, type, font } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, radius, space, font),
    [colors, radius, space, font],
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

  const isClosed = (ledgerState.closedPeriods || []).some(
    p => p.year === selectedYear && p.month === selectedMonth,
  );

  const bucketColor = bucket => {
    if (bucket === BudgetBucket.WANTS) return colors.wants;
    if (bucket === BudgetBucket.SAVINGS) return colors.savings;
    return colors.needs;
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <View>
          <Text style={[type.title, { color: colors.text }]}>Monthly Plan</Text>
          <Text style={[type.caption, { color: colors.textMuted }]}>
            {MONTH_FULL[selectedMonth - 1]} {selectedYear}
            {isClosed ? ' · Closed' : ''}
          </Text>
        </View>
        <Pressable style={styles.pillBtn} onPress={onOpenCategories}>
          <SlidersHorizontal size={14} color={colors.text} />
          <Text style={styles.pillBtnText}>Categories</Text>
        </Pressable>
      </View>

      {/* Hero: 3 Bucket Rings */}
      <Card>
        <Text style={[type.label, { color: colors.textMuted, marginBottom: space.md }]}>
          50 / 30 / 20 Breakdown
        </Text>
        <View style={styles.ringsRow}>
          {[
            { key: BudgetBucket.NEEDS, label: 'Needs', color: colors.needs },
            { key: BudgetBucket.WANTS, label: 'Wants', color: colors.wants },
            { key: BudgetBucket.SAVINGS, label: 'Savings', color: colors.savings },
          ].map(({ key, label, color }) => {
            const b = summary.bucketSummaries[key] || { budgetedPaise: 0, spentPaise: 0 };
            const left = b.budgetedPaise - b.spentPaise;
            const progress = b.budgetedPaise > 0 ? b.spentPaise / b.budgetedPaise : 0;
            return (
              <View key={key} style={styles.ringCol}>
                <ProgressRing
                  progress={progress}
                  size={92}
                  stroke={9}
                  color={color}
                  track={colors.surfaceAlt}>
                  <MoneyText
                    paise={left}
                    masked={isPrivacy}
                    showPaise={false}
                    style={[type.caption, { color: colors.text, fontFamily: font.bold }]}
                  />
                  <Text style={{ fontSize: 10, color: colors.textMuted, fontFamily: font.medium }}>
                    left
                  </Text>
                </ProgressRing>
                <Text style={[type.body, { color: colors.text, fontFamily: font.bold, marginTop: 8 }]}>
                  {label}
                </Text>
                <MoneyText
                  paise={b.budgetedPaise}
                  masked={isPrivacy}
                  showPaise={false}
                  style={[type.caption, { color: colors.textMuted }]}
                />
              </View>
            );
          })}
        </View>
      </Card>

      {/* Month Close & Budget Autopilot */}
      <Pressable style={styles.closeCard} onPress={onOpenMonthClose}>
        <View style={styles.flex1}>
          <Text style={styles.closeTitle}>Month Close & Autopilot</Text>
          <Text style={styles.closeSub}>
            {isClosed
              ? 'Period closed · view summary & trailing average plan'
              : 'Close month or apply 3–6 mo average suggestions'}
          </Text>
        </View>
        <Text style={styles.closeArrow}>›</Text>
      </Pressable>

      {/* Category Rows */}
      <Card>
        <SectionHeader
          title="Categories"
          actionLabel="Edit ›"
          onAction={onOpenCategories}
          colors={{ text: colors.text, primary: colors.primary }}
        />
        <View style={styles.catList}>
          {summary.categorySummaries.map((cat, idx) => {
            const color = bucketColor(cat.bucket);
            const showAttention = cat.isExceeded || cat.isWarning;
            return (
              <View
                key={cat.id}
                style={[
                  styles.catRow,
                  idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                ]}>
                <View style={styles.rowBetween}>
                  <View style={styles.dotLabel}>
                    <CategoryIcon category={cat} size={30} iconSize={15} />
                    <Text style={[type.body, { color: colors.text, fontFamily: font.semibold }]}>
                      {cat.name}
                    </Text>
                  </View>
                  {showAttention ? (
                    <SemanticBadge
                      type={cat.isExceeded ? 'OVER' : 'WARNING'}
                      label={cat.isExceeded ? 'Over' : `${cat.percentageUsed}%`}
                      colors={colors}
                    />
                  ) : (
                    <Text style={[type.caption, { color: colors.textMuted }]}>
                      {cat.percentageUsed}%
                    </Text>
                  )}
                </View>

                <ProgressTrack
                  percent={cat.percentageUsed}
                  color={cat.isExceeded ? colors.expense : color}
                  trackColor={colors.surfaceAlt}
                />

                <View style={styles.rowBetween}>
                  <View style={styles.amountInline}>
                    <MoneyText
                      paise={cat.spentPaise}
                      masked={isPrivacy}
                      showPaise={false}
                      style={[type.caption, { color: colors.text, fontFamily: font.semibold }]}
                    />
                    <Text style={[type.caption, { color: colors.textMuted }]}> / </Text>
                    <MoneyText
                      paise={cat.budgetedPaise}
                      masked={isPrivacy}
                      showPaise={false}
                      style={[type.caption, { color: colors.textMuted }]}
                    />
                  </View>
                  <View style={styles.amountInline}>
                    <Text
                      style={[
                        type.caption,
                        { color: cat.remainingPaise >= 0 ? colors.income : colors.expense },
                      ]}>
                      {cat.remainingPaise >= 0 ? 'Left ' : 'Over '}
                    </Text>
                    <MoneyText
                      paise={Math.abs(cat.remainingPaise)}
                      masked={isPrivacy}
                      showPaise={false}
                      style={[
                        type.caption,
                        {
                          color: cat.remainingPaise >= 0 ? colors.income : colors.expense,
                          fontFamily: font.bold,
                        },
                      ]}
                    />
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </Card>
    </ScrollView>
  );
}

const createStyles = (colors, radius, space, font) =>
  StyleSheet.create({
    flex1: { flex: 1, paddingRight: 8 },
    container: { flex: 1, backgroundColor: colors.bg },
    content: { padding: space.lg, paddingBottom: TAB_BAR_SPACE, gap: space.lg },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    pillBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.pill,
    },
    pillBtnText: { color: colors.text, fontSize: 12.5, fontFamily: font.bold },
    ringsRow: { flexDirection: 'row', justifyContent: 'space-between' },
    ringCol: { alignItems: 'center', flex: 1 },
    closeCard: {
      backgroundColor: colors.primarySoft,
      borderRadius: radius.lg,
      padding: space.lg,
      flexDirection: 'row',
      alignItems: 'center',
    },
    closeTitle: { color: colors.primary, fontSize: 15, fontFamily: font.bold },
    closeSub: { color: colors.textMuted, fontSize: 12.5, fontFamily: font.medium, marginTop: 2 },
    closeArrow: { color: colors.primary, fontSize: 22, fontFamily: font.bold },
    catList: { marginTop: space.sm },
    catRow: { gap: 7, paddingVertical: 10 },
    rowBetween: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    dotLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    amountInline: { flexDirection: 'row', alignItems: 'center' },
  });
