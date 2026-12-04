import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Plus } from 'lucide-react-native';
import { EmptyState, ProgressTrack } from '../components';
import { BuddyAvatar } from '../ui/BuddyMoodCard';
import Card from '../ui/Card';
import { CategoryIcon } from '../ui/CategoryIcon';
import DivergingNetChart from '../ui/DivergingNetChart';
import DonutChart from '../ui/DonutChart';
import { CalendarBillsIllustration } from '../ui/Illustrations';
import MoneyText from '../ui/MoneyText';
import ProgressRing from '../ui/ProgressRing';
import { TAB_BAR_SPACE, useTheme } from '../ui/theme';
import { computeMonthlySummary } from '../utils/budgetCalculator';
import { computeCashFlowForecast } from '../utils/cashFlowForecast';
import { getIstDateParts, MONTH_FULL } from '../utils/istDate';
import { parseRupeesToPaise } from '../utils/moneyFormatter';

export default function InsightsScreen({
  ledgerState,
  selectedYear,
  selectedMonth,
  isPrivacy,
  onAddCommitment,
}) {
  const { colors, radius, space, type, font } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, radius, space, font),
    [colors, radius, space, font],
  );

  const [reportTab, setReportTab] = useState('EXPENSE'); // 'EXPENSE' | 'INCOME' | 'NET'
  const [showAddSub, setShowAddSub] = useState(false);
  const [subName, setSubName] = useState('');
  const [subAmount, setSubAmount] = useState('');
  const [subDueDay, setSubDueDay] = useState('15');
  const [subError, setSubError] = useState(null);

  const forecast = useMemo(
    () =>
      computeCashFlowForecast({
        accounts: ledgerState.accounts,
        transactions: ledgerState.transactions,
        commitments: ledgerState.commitments,
      }),
    [ledgerState.accounts, ledgerState.transactions, ledgerState.commitments],
  );

  const monthlySummary = useMemo(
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

  const topCategories = useMemo(
    () =>
      [...monthlySummary.categorySummaries]
        .filter(c => c.spentPaise > 0)
        .sort((a, b) => b.spentPaise - a.spentPaise)
        .slice(0, 5),
    [monthlySummary.categorySummaries],
  );

  const retainedRatio =
    forecast.currentLiquidBalancePaise > 0
      ? Math.max(0, forecast.projectedEndOfMonthBalancePaise) / forecast.currentLiquidBalancePaise
      : 0;

  const totalMonthIncomePaise = useMemo(() => {
    let inc = 0;
    for (const tx of ledgerState.transactions || []) {
      if (tx.status === 'IGNORED' || tx.status === 'PENDING') continue;
      const p = getIstDateParts(tx.occurredAt || tx.createdAt);
      if (p.year === selectedYear && p.month === selectedMonth && (tx.kind === 'INCOME' || tx.direction === 'IN')) {
        inc += tx.amountPaise || 0;
      }
    }
    return inc > 0 ? inc : ledgerState.incomePaise || 0;
  }, [ledgerState.transactions, ledgerState.incomePaise, selectedYear, selectedMonth]);

  const netSavedPaise = totalMonthIncomePaise - monthlySummary.totalSpentPaise;
  const savedPct =
    totalMonthIncomePaise > 0
      ? Math.max(0, Math.round((netSavedPaise / totalMonthIncomePaise) * 100))
      : 0;

  const expenseDonutSlices = useMemo(() => {
    const sliceColors = ['#C94A2D', '#7C3AED', '#EC4899', '#2563EB', '#14B8A6', '#D97706'];
    return [...monthlySummary.categorySummaries]
      .filter(c => c.spentPaise > 0)
      .sort((a, b) => b.spentPaise - a.spentPaise)
      .map((c, idx) => ({
        key: c.id,
        label: c.name,
        value: c.spentPaise,
        color: sliceColors[idx % sliceColors.length],
        category: c,
      }));
  }, [monthlySummary.categorySummaries]);

  const sixMonthBars = useMemo(() => {
    const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const result = [];
    for (let offset = 5; offset >= 0; offset--) {
      let y = selectedYear;
      let m = selectedMonth - offset;
      while (m <= 0) {
        y -= 1;
        m += 12;
      }
      let inc = 0;
      let exp = 0;
      for (const tx of ledgerState.transactions || []) {
        if (tx.status === 'IGNORED') continue;
        const p = getIstDateParts(tx.occurredAt || tx.createdAt);
        if (p.year === y && p.month === m) {
          if (tx.kind === 'INCOME' || tx.direction === 'IN') inc += tx.amountPaise || 0;
          if (tx.kind === 'EXPENSE') exp += tx.amountPaise || 0;
        }
      }
      result.push({
        label: shortMonths[m - 1],
        incomePaise: inc || (offset === 0 ? ledgerState.incomePaise : 0),
        expensePaise: exp,
      });
    }
    return result;
  }, [ledgerState.transactions, ledgerState.incomePaise, selectedYear, selectedMonth]);

  const handleSaveCommitment = async () => {
    if (!subName.trim()) {
      setSubError('Enter a subscription or bill name');
      return;
    }
    try {
      const amountPaise = parseRupeesToPaise(subAmount, false);
      const dueDay = Math.min(31, Math.max(1, Number.parseInt(subDueDay || '1', 10) || 1));
      await onAddCommitment({
        name: subName.trim(),
        amountPaise,
        dueDay,
        type: 'SUBSCRIPTION',
      });
      setSubName('');
      setSubAmount('');
      setSubDueDay('15');
      setSubError(null);
      setShowAddSub(false);
    } catch (err) {
      setSubError(err.message || 'Invalid amount');
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <View>
          <Text style={[type.label, { color: colors.textMuted }]}>REPORTS</Text>
          <Text style={[type.title, { color: colors.text }]}>
            {reportTab === 'EXPENSE'
              ? 'Expense'
              : reportTab === 'INCOME'
              ? 'Income'
              : 'Net income'}
          </Text>
        </View>
        <Pressable style={styles.addBtn} onPress={() => setShowAddSub(true)}>
          <Plus size={14} color={colors.onPrimary} />
          <Text style={styles.addBtnText}>Bill</Text>
        </Pressable>
      </View>

      {/* Segmented Control: Expense | Income | Net */}
      <View style={styles.segmentRow}>
        {[
          { key: 'EXPENSE', label: 'Expense' },
          { key: 'INCOME', label: 'Income' },
          { key: 'NET', label: 'Net' },
        ].map(tab => {
          const active = reportTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              onPress={() => setReportTab(tab.key)}>
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {reportTab === 'EXPENSE' && (
        <>
          <View style={[styles.espressoHero, { backgroundColor: colors.heroBg }]}>
            <View style={styles.espressoTop}>
              <View style={{ flex: 1 }}>
                <Text style={[type.label, { color: colors.heroMuted }]}>
                  TOTAL SPENT · {MONTH_FULL[selectedMonth - 1]} {selectedYear}
                </Text>
                <MoneyText
                  paise={monthlySummary.totalSpentPaise}
                  masked={isPrivacy}
                  showPaise={false}
                  style={[type.display, { color: colors.heroText, marginTop: 4 }]}
                />
              </View>
              {ledgerState.playfulMode ? (
                <BuddyAvatar
                  mood={monthlySummary.totalSpentPaise > totalMonthIncomePaise ? 'cautious' : 'calm'}
                  size={56}
                />
              ) : null}
            </View>
            {ledgerState.playfulMode && topCategories.length > 0 ? (
              <View style={[styles.quoteBox, { borderLeftColor: colors.expense }]}>
                <Text style={[type.caption, { color: colors.heroText, lineHeight: 18 }]}>
                  "{topCategories[0].name} led this month's spending. No shame — just awareness."
                </Text>
              </View>
            ) : null}
          </View>

          <Card>
            <Text style={[type.label, { color: colors.textMuted, marginBottom: space.md }]}>
              BREAKDOWN
            </Text>
            <DonutChart slices={expenseDonutSlices} />
            {expenseDonutSlices.length > 0 ? (
              <View style={{ marginTop: space.lg, gap: space.md }}>
                {expenseDonutSlices.map(slice => {
                  const pct =
                    monthlySummary.totalSpentPaise > 0
                      ? (slice.value * 100) / monthlySummary.totalSpentPaise
                      : 0;
                  return (
                    <View key={slice.key} style={{ gap: 6 }}>
                      <View style={styles.breakdownRow}>
                        <View style={styles.breakdownLeft}>
                          <CategoryIcon
                            category={slice.category}
                            size={32}
                            iconSize={16}
                            colorOverride={slice.color}
                          />
                          <Text style={[type.body, { color: colors.text, fontFamily: font.semibold }]}>
                            {slice.label}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <MoneyText
                            paise={slice.value}
                            masked={isPrivacy}
                            showPaise={false}
                            style={[type.body, { color: colors.text, fontFamily: font.bold }]}
                          />
                          <Text style={[type.caption, { color: colors.textMuted }]}>
                            {pct.toFixed(1)}%
                          </Text>
                        </View>
                      </View>
                      <ProgressTrack
                        percent={Math.min(100, Math.round(pct))}
                        color={slice.color}
                        trackColor={colors.surfaceAlt}
                      />
                    </View>
                  );
                })}
              </View>
            ) : null}
          </Card>
        </>
      )}

      {reportTab === 'INCOME' && (
        <View style={[styles.espressoHero, { backgroundColor: colors.heroBg }]}>
          <Text style={[type.label, { color: colors.heroMuted }]}>
            TOTAL INCOME · {MONTH_FULL[selectedMonth - 1]} {selectedYear}
          </Text>
          <MoneyText
            paise={totalMonthIncomePaise}
            masked={isPrivacy}
            showPaise={false}
            style={[type.display, { color: colors.heroText, marginTop: 4 }]}
          />
          <Text style={[type.caption, { color: colors.heroMuted, marginTop: 6 }]}>
            Net retained after expenses:{' '}
            {isPrivacy ? '••••' : `${savedPct}%`}
          </Text>
        </View>
      )}

      {reportTab === 'NET' && (
        <>
          <Card style={{ backgroundColor: colors.incomeSoft }}>
            <Text style={[type.label, { color: colors.income }]}>
              NET · {MONTH_FULL[selectedMonth - 1]} {selectedYear}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
              <MoneyText
                paise={netSavedPaise}
                masked={isPrivacy}
                showSign
                showPaise={false}
                style={[type.display, { color: netSavedPaise >= 0 ? colors.income : colors.expense }]}
              />
              <Text style={[type.caption, { color: colors.textMuted }]}>
                {netSavedPaise >= 0 ? 'saved' : 'deficit'}
              </Text>
            </View>
            <Text style={[type.caption, { color: colors.text, marginTop: 6 }]}>
              You kept {savedPct}% of what came in this month.
            </Text>
          </Card>

          <Card>
            <Text style={[type.label, { color: colors.textMuted, marginBottom: space.sm }]}>
              INCOME VS. EXPENSE (6M)
            </Text>
            <DivergingNetChart items={sixMonthBars} />

            <View style={styles.tableHeader}>
              <Text style={[type.label, { color: colors.textMuted, flex: 1 }]}>PERIOD</Text>
              <Text style={[type.label, { color: colors.textMuted, flex: 1, textAlign: 'right' }]}>INCOME</Text>
              <Text style={[type.label, { color: colors.textMuted, flex: 1, textAlign: 'right' }]}>EXPENSE</Text>
              <Text style={[type.label, { color: colors.textMuted, flex: 1, textAlign: 'right' }]}>NET</Text>
            </View>
            {[...sixMonthBars].reverse().slice(0, 4).map(row => {
              const net = row.incomePaise - row.expensePaise;
              return (
                <View key={row.label} style={styles.tableRow}>
                  <Text style={[type.caption, { color: colors.text, flex: 1, fontFamily: font.semibold }]}>
                    {row.label}
                  </Text>
                  <MoneyText
                    paise={row.incomePaise}
                    masked={isPrivacy}
                    showPaise={false}
                    style={[type.caption, { color: colors.income, flex: 1, textAlign: 'right' }]}
                  />
                  <MoneyText
                    paise={-row.expensePaise}
                    masked={isPrivacy}
                    showPaise={false}
                    style={[type.caption, { color: colors.expense, flex: 1, textAlign: 'right' }]}
                  />
                  <MoneyText
                    paise={net}
                    showSign
                    masked={isPrivacy}
                    showPaise={false}
                    style={[type.caption, { color: colors.text, flex: 1, textAlign: 'right', fontFamily: font.bold }]}
                  />
                </View>
              );
            })}
          </Card>
        </>
      )}

      {/* Hero: End-of-Month Cash-Flow Forecast Ring */}
      <Card>
        <View style={styles.heroRow}>
          <ProgressRing
            progress={retainedRatio}
            size={104}
            stroke={10}
            color={
              forecast.projectedEndOfMonthBalancePaise >= 0
                ? colors.savings
                : colors.expense
            }
            track={colors.surfaceAlt}>
            <Text style={[type.label, { color: colors.textMuted, fontSize: 9.5 }]}>
              EOM EST.
            </Text>
            <MoneyText
              paise={forecast.projectedEndOfMonthBalancePaise}
              masked={isPrivacy}
              showPaise={false}
              style={[type.caption, { color: colors.text, fontFamily: font.bold }]}
            />
          </ProgressRing>

          <View style={styles.flex1}>
            <Text style={[type.label, { color: colors.textMuted }]}>
              End-of-month balance
            </Text>
            <MoneyText
              paise={forecast.projectedEndOfMonthBalancePaise}
              masked={isPrivacy}
              showSign
              style={[
                type.title,
                {
                  color:
                    forecast.projectedEndOfMonthBalancePaise >= 0
                      ? colors.income
                      : colors.expense,
                  marginTop: 2,
                },
              ]}
            />
            <Text style={[type.caption, { color: colors.textMuted, marginTop: 2 }]}>
              {forecast.daysRemainingInMonth} days left in month
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <RowLine
          label="Liquid Balance Now"
          paise={forecast.currentLiquidBalancePaise}
          masked={isPrivacy}
          color={colors.income}
          colors={colors}
          type={type}
          font={font}
        />
        <RowLine
          label="Upcoming Subscriptions & Bills"
          paise={-forecast.upcomingCommitmentsPaise}
          masked={isPrivacy}
          color={forecast.upcomingCommitmentsPaise > 0 ? colors.expense : colors.textMuted}
          colors={colors}
          type={type}
          font={font}
        />
        <RowLine
          label="Card Dues This Month"
          paise={-forecast.upcomingCardDuesPaise}
          masked={isPrivacy}
          color={forecast.upcomingCardDuesPaise > 0 ? colors.expense : colors.textMuted}
          colors={colors}
          type={type}
          font={font}
        />
        <RowLine
          label="Est. Remaining Daily Spend"
          paise={-forecast.projectedRemainingSpendPaise}
          masked={isPrivacy}
          color={forecast.projectedRemainingSpendPaise > 0 ? colors.expense : colors.textMuted}
          colors={colors}
          type={type}
          font={font}
        />
      </Card>

      {/* Tracked Subscriptions & Bills */}
      <Card>
        <Text style={[type.heading, { color: colors.text, marginBottom: space.sm }]}>
          Recurring Bills & Subscriptions
        </Text>
        {ledgerState.commitments.length === 0 ? (
          <EmptyState
            illustration={<CalendarBillsIllustration size={84} />}
            title="No recurring bills yet"
            subtitle="Add Netflix, Rent, or SIPs to include them in your end-of-month forecast."
            actionLabel="Add Recurring Bill"
            onAction={() => setShowAddSub(true)}
            colors={{
              text: colors.text,
              textMuted: colors.textMuted,
              primary: colors.primary,
              onPrimary: colors.onPrimary,
              surfaceContainer: colors.surfaceAlt,
            }}
          />
        ) : (
          ledgerState.commitments.map((c, idx) => (
            <View
              key={c.id}
              style={[
                styles.listRow,
                idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
              ]}>
              <Text style={[type.body, { color: colors.text }]}>
                {c.name} · Day {c.dueDay}
              </Text>
              <MoneyText
                paise={c.amountPaise}
                masked={isPrivacy}
                style={[type.body, { color: colors.text, fontFamily: font.bold }]}
              />
            </View>
          ))
        )}
      </Card>

      <Modal visible={showAddSub} animationType="slide" onRequestClose={() => setShowAddSub(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalTopBar}>
            <Pressable onPress={() => setShowAddSub(false)} style={styles.backBtn}>
              <ArrowLeft size={22} color={colors.text} />
            </Pressable>
            <Text style={[type.heading, { color: colors.text }]}>Add Recurring Bill</Text>
            <Pressable onPress={handleSaveCommitment}>
              <Text style={[type.body, { color: colors.primary, fontFamily: font.bold }]}>
                Save
              </Text>
            </Pressable>
          </View>

          <View style={styles.modalBody}>
            <Text style={[type.caption, { color: colors.textMuted }]}>Name</Text>
            <TextInput
              style={styles.input}
              value={subName}
              onChangeText={setSubName}
              placeholder="e.g. Netflix, Fiber Internet, Rent"
              placeholderTextColor={colors.textMuted}
            />
            <Text style={[type.caption, { color: colors.textMuted }]}>Monthly Amount (₹)</Text>
            <TextInput
              style={styles.input}
              value={subAmount}
              onChangeText={setSubAmount}
              keyboardType="decimal-pad"
              placeholder="e.g. 649"
              placeholderTextColor={colors.textMuted}
            />
            <Text style={[type.caption, { color: colors.textMuted }]}>Due Day (1–31)</Text>
            <TextInput
              style={styles.input}
              value={subDueDay}
              onChangeText={t => setSubDueDay(t.replace(/\D/g, '').slice(0, 2))}
              keyboardType="number-pad"
              placeholder="15"
              placeholderTextColor={colors.textMuted}
            />
            {subError ? (
              <Text style={{ color: colors.expense, fontFamily: font.bold }}>{subError}</Text>
            ) : null}
          </View>
        </SafeAreaView>
      </Modal>
    </ScrollView>
  );
}

function RowLine({ label, paise, masked, color, colors, type, font }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}>
      <Text style={[type.caption, { color: colors.textMuted, flex: 1, paddingRight: 8 }]}>
        {label}
      </Text>
      <MoneyText
        paise={paise}
        masked={masked}
        style={[type.caption, { color, fontFamily: font.bold }]}
      />
    </View>
  );
}

const createStyles = (colors, radius, space, font) =>
  StyleSheet.create({
    flex1: { flex: 1 },
    container: { flex: 1, backgroundColor: colors.bg },
    content: { padding: space.lg, gap: space.lg, paddingBottom: TAB_BAR_SPACE },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.pill,
    },
    addBtnText: { color: colors.onPrimary, fontSize: 13, fontFamily: font.bold },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginVertical: space.md,
    },
    listRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 10,
    },
    modalSafe: { flex: 1, backgroundColor: colors.bg },
    modalTopBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      backgroundColor: colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    backBtn: { width: 40, height: 40, justifyContent: 'center' },
    modalBody: { padding: space.lg, gap: space.sm },
    input: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
      color: colors.text,
      fontSize: 15,
      fontFamily: font.medium,
    },
    segmentRow: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceAlt,
      borderRadius: radius.md,
      padding: 4,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: radius.sm,
      alignItems: 'center',
    },
    segmentBtnActive: { backgroundColor: colors.surface },
    segmentText: { color: colors.textMuted, fontSize: 13, fontFamily: font.semibold },
    segmentTextActive: { color: colors.text, fontFamily: font.bold },
    espressoHero: {
      borderRadius: radius.lg,
      padding: space.lg,
      gap: space.md,
    },
    espressoTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    quoteBox: {
      borderLeftWidth: 3,
      paddingLeft: 12,
      paddingVertical: 2,
    },
    breakdownRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    breakdownLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, paddingRight: 8 },
    tableHeader: {
      flexDirection: 'row',
      paddingTop: space.md,
      marginTop: space.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingBottom: 6,
    },
    tableRow: {
      flexDirection: 'row',
      paddingVertical: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
  });
