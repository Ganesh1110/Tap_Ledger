import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import { computeMonthlySummary } from '../utils/budgetCalculator';
import { computeCashFlowForecast } from '../utils/cashFlowForecast';
import { formatPaiseToRupees, parseRupeesToPaise } from '../utils/moneyFormatter';

export default function InsightsScreen({
  ledgerState,
  selectedYear,
  selectedMonth,
  isPrivacy,
  onAddCommitment,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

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

  const mask = (paise, opts) =>
    isPrivacy ? '₹ ••••••' : formatPaiseToRupees(paise, opts);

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
        <Text style={styles.title}>Insights & Forecast</Text>
        <Pressable style={styles.addBtn} onPress={() => setShowAddSub(true)}>
          <Text style={styles.addBtnText}>+ Subscription</Text>
        </Pressable>
      </View>

      {/* End-of-Month Cash-Flow Forecast */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.flex1}>
            <Text style={styles.cardTitle}>End-of-Month Cash-Flow Forecast</Text>
            <Text style={styles.cardSub}>
              {forecast.daysRemainingInMonth} days remaining this month
            </Text>
          </View>
          <Text
            style={[
              styles.projectedVal,
              {
                color:
                  forecast.projectedEndOfMonthBalancePaise >= 0
                    ? colors.income
                    : colors.expense,
              },
            ]}>
            {mask(forecast.projectedEndOfMonthBalancePaise, { showSign: true })}
          </Text>
        </View>

        <View style={styles.divider} />

        <RowLine
          label="Current Liquid Balance"
          value={mask(forecast.currentLiquidBalancePaise)}
          color={colors.income}
          colors={colors}
        />
        <RowLine
          label="Upcoming Subscriptions & Bills"
          value={
            forecast.upcomingCommitmentsPaise > 0
              ? `-${mask(forecast.upcomingCommitmentsPaise)}`
              : mask(0)
          }
          color={forecast.upcomingCommitmentsPaise > 0 ? colors.expense : colors.text}
          colors={colors}
        />
        <RowLine
          label="Credit Card Dues This Month"
          value={
            forecast.upcomingCardDuesPaise > 0
              ? `-${mask(forecast.upcomingCardDuesPaise)}`
              : mask(0)
          }
          color={forecast.upcomingCardDuesPaise > 0 ? colors.expense : colors.text}
          colors={colors}
        />
        <RowLine
          label={`Est. Recurring Spend (${mask(forecast.dailyRecurringSpendPaise)}/day)`}
          value={
            forecast.projectedRemainingSpendPaise > 0
              ? `-${mask(forecast.projectedRemainingSpendPaise)}`
              : mask(0)
          }
          color={forecast.projectedRemainingSpendPaise > 0 ? colors.expense : colors.text}
          colors={colors}
        />

        {forecast.upcomingItems.length > 0 && (
          <>
            <View style={styles.divider} />
            <Text style={styles.subHeader}>Upcoming Scheduled Outflows</Text>
            {forecast.upcomingItems.map(item => (
              <View key={item.id} style={styles.rowBetween}>
                <Text style={styles.itemLabel}>
                  {item.title} · Day {item.dueDay} (
                  {item.type === 'CREDIT_CARD_DUE' ? 'Card Due' : 'Bill'})
                </Text>
                <Text style={[styles.itemVal, { color: colors.expense }]}>
                  -{mask(item.amountPaise)}
                </Text>
              </View>
            ))}
          </>
        )}
      </View>

      {/* Top Spending Categories */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Top Spending Categories</Text>
        {topCategories.length === 0 ? (
          <Text style={styles.cardSub}>No expenses recorded for this month yet.</Text>
        ) : (
          topCategories.map(cat => (
            <View key={cat.id} style={styles.rowBetween}>
              <Text style={styles.itemLabel}>{cat.name}</Text>
              <Text style={[styles.itemVal, { color: colors.expense }]}>
                {mask(cat.spentPaise)}
              </Text>
            </View>
          ))
        )}
      </View>

      {/* Active Subscriptions List */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Tracked Subscriptions & Bills</Text>
        {ledgerState.commitments.length === 0 ? (
          <Text style={styles.cardSub}>
            Tap "+ Subscription" to add recurring bills (Netflix, Rent, SIPs) for forecasting.
          </Text>
        ) : (
          ledgerState.commitments.map(c => (
            <View key={c.id} style={styles.rowBetween}>
              <Text style={styles.itemLabel}>
                {c.name} · Due Day {c.dueDay}
              </Text>
              <Text style={[styles.itemVal, { color: colors.text }]}>
                {mask(c.amountPaise)}
              </Text>
            </View>
          ))
        )}
      </View>

      <Modal visible={showAddSub} animationType="slide" onRequestClose={() => setShowAddSub(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalTopBar}>
            <Pressable onPress={() => setShowAddSub(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Text style={styles.modalTitle}>Add Subscription / Bill</Text>
            <Pressable onPress={handleSaveCommitment}>
              <Text style={styles.saveText}>Save</Text>
            </Pressable>
          </View>

          <View style={styles.modalBody}>
            <Text style={styles.label}>Name</Text>
            <TextInput
              style={styles.input}
              value={subName}
              onChangeText={setSubName}
              placeholder="e.g. Netflix, Fiber Internet, Rent"
              placeholderTextColor={colors.textMuted}
            />
            <Text style={styles.label}>Monthly Amount (₹)</Text>
            <TextInput
              style={styles.input}
              value={subAmount}
              onChangeText={setSubAmount}
              keyboardType="decimal-pad"
              placeholder="e.g. 649"
              placeholderTextColor={colors.textMuted}
            />
            <Text style={styles.label}>Due Day (1–31)</Text>
            <TextInput
              style={styles.input}
              value={subDueDay}
              onChangeText={t => setSubDueDay(t.replace(/\D/g, '').slice(0, 2))}
              keyboardType="number-pad"
              placeholder="15"
              placeholderTextColor={colors.textMuted}
            />
            {subError ? <Text style={styles.error}>{subError}</Text> : null}
          </View>
        </SafeAreaView>
      </Modal>
    </ScrollView>
  );
}

function RowLine({ label, value, color, colors }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
      <Text style={{ color: colors.textMuted, fontSize: 13, flex: 1, paddingRight: 8 }}>
        {label}
      </Text>
      <Text style={{ color, fontSize: 13, fontWeight: '700' }}>{value}</Text>
    </View>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    flex1: { flex: 1, paddingRight: 8 },
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing.md, gap: Spacing.md, paddingBottom: 36 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { color: colors.text, fontSize: 22, fontWeight: '800' },
    addBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
    },
    addBtnText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      gap: Spacing.xs,
    },
    rowBetween: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    cardTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    cardSub: { color: colors.textMuted, fontSize: 12 },
    projectedVal: { fontSize: 18, fontWeight: '800' },
    divider: { height: 1, backgroundColor: colors.outline, marginVertical: 4 },
    subHeader: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
    itemLabel: { color: colors.text, fontSize: 13, flex: 1, paddingRight: 8 },
    itemVal: { fontSize: 13, fontWeight: '700' },
    modalSafe: { flex: 1, backgroundColor: colors.background },
    modalTopBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.outline,
    },
    cancelText: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
    modalTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    saveText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
    modalBody: { padding: Spacing.md, gap: Spacing.sm },
    label: { color: colors.textMuted, fontSize: 13, fontWeight: '600', marginTop: 4 },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 15,
    },
    error: { color: colors.expense, fontSize: 13, fontWeight: '600', marginTop: 4 },
  });
