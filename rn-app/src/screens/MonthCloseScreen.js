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
import { SafeAreaView } from 'react-native-safe-area-context';
import { ConfirmModal } from '../components';
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import { computeBudgetAutopilot } from '../utils/budgetAutopilot';
import { computeMonthlySummary } from '../utils/budgetCalculator';
import { MONTH_FULL } from '../utils/istDate';
import { formatPaiseToRupees } from '../utils/moneyFormatter';

export default function MonthCloseScreen({
  visible = true,
  ledgerState,
  selectedYear,
  selectedMonth,
  isPrivacy,
  onClose,
  onApplyAutopilot,
  onCloseMonth,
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

  const autopilot = useMemo(
    () =>
      computeBudgetAutopilot({
        year: selectedYear,
        month: selectedMonth,
        allocations: ledgerState.allocations,
        categories: ledgerState.categories,
        transactions: ledgerState.transactions,
      }),
    [selectedYear, selectedMonth, ledgerState],
  );

  const [selectedIds, setSelectedIds] = useState(() =>
    autopilot.suggestions
      .filter(s => s.deltaPaise !== 0)
      .map(s => s.categoryId),
  );
  const [appliedMessage, setAppliedMessage] = useState(null);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  const isClosed = (ledgerState.closedPeriods || []).some(
    p => p.year === selectedYear && p.month === selectedMonth,
  );

  const mask = (paise, opts) =>
    isPrivacy ? '₹ ••••••' : formatPaiseToRupees(paise, opts);

  const toggleId = id => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  };

  const handleApply = async () => {
    const updates = {};
    for (const s of autopilot.suggestions) {
      if (selectedIds.includes(s.categoryId)) {
        updates[s.categoryId] = s.suggestedBudgetPaise;
      }
    }
    if (Object.keys(updates).length === 0) return;
    await onApplyAutopilot(updates);
    setAppliedMessage(`Applied ${Object.keys(updates).length} autopilot allocations.`);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Text style={styles.topTitle}>Month Close</Text>
          <View style={{ width: 56 }} />
        </View>
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {MONTH_FULL[selectedMonth - 1]} {selectedYear}
            </Text>
            {isClosed && (
              <View style={styles.closedBadge}>
                <Text style={styles.closedBadgeText}>CLOSED</Text>
              </View>
            )}
          </View>

      {/* Period Summary */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Period Summary</Text>
        <RowLine label="Monthly Income" value={mask(summary.incomePaise)} color={colors.income} colors={colors} />
        <RowLine label="Total Budgeted" value={mask(summary.totalBudgetedPaise)} color={colors.text} colors={colors} />
        <RowLine label="Total Spent" value={mask(summary.totalSpentPaise)} color={colors.expense} colors={colors} />
        <RowLine
          label="Budget Remaining"
          value={mask(summary.remainingSpendBudgetPaise)}
          color={summary.remainingSpendBudgetPaise >= 0 ? colors.income : colors.expense}
          colors={colors}
        />
      </View>

      {/* Budget Autopilot */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Budget Autopilot</Text>
        <Text style={styles.cardSub}>
          {autopilot.hasMinimumHistory
            ? `Next month suggestions from trailing ${autopilot.maxMonthsSampled}-month average`
            : `Early estimate from ${autopilot.maxMonthsSampled} month(s) of data (3–6 months recommended)`}
        </Text>

        <View style={styles.divider} />

        {autopilot.suggestions.map(s => {
          const checked = selectedIds.includes(s.categoryId);
          return (
            <Pressable
              key={s.categoryId}
              style={styles.autoRow}
              onPress={() => toggleId(s.categoryId)}>
              <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                {checked && <Text style={styles.checkmark}>✓</Text>}
              </View>
              <View style={styles.autoMid}>
                <Text style={styles.autoName}>{s.categoryName}</Text>
                <Text style={styles.autoSub}>
                  Now {mask(s.currentBudgetPaise)} · Avg {mask(s.trailingAverageSpendPaise)}
                </Text>
              </View>
              <View style={styles.autoRight}>
                <Text style={styles.autoSuggested}>{mask(s.suggestedBudgetPaise)}</Text>
                {s.deltaPaise !== 0 && (
                  <Text
                    style={[
                      styles.autoDelta,
                      { color: s.deltaPaise > 0 ? colors.expense : colors.income },
                    ]}>
                    {s.deltaPaise > 0 ? '+' : '-'}
                    {mask(Math.abs(s.deltaPaise))}
                  </Text>
                )}
              </View>
            </Pressable>
          );
        })}

        {appliedMessage ? (
          <Text style={[styles.statusText, { color: colors.income }]}>{appliedMessage}</Text>
        ) : null}

        <Pressable
          style={[styles.primaryBtn, selectedIds.length === 0 && styles.disabledBtn]}
          disabled={selectedIds.length === 0}
          onPress={handleApply}>
          <Text style={styles.primaryBtnText}>
            Apply {selectedIds.length} Suggested Allocations
          </Text>
        </Pressable>
      </View>

      {/* Close Month */}
      {!isClosed && (
        <Pressable
          style={styles.outlinedBtn}
          onPress={() => setShowCloseConfirm(true)}>
          <Text style={styles.outlinedBtnText}>
            Close {MONTH_FULL[selectedMonth - 1]} {selectedYear}
          </Text>
        </Pressable>
      )}

      <ConfirmModal
        visible={showCloseConfirm}
        title={`Close ${MONTH_FULL[selectedMonth - 1]} ${selectedYear}?`}
        message="Closing locks this period in your Month Close history. You can still view summaries anytime."
        confirmLabel="Close Period"
        colors={colors}
        onCancel={() => setShowCloseConfirm(false)}
        onConfirm={async () => {
          setShowCloseConfirm(false);
          await onCloseMonth({ year: selectedYear, month: selectedMonth, summary });
        }}
      />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function RowLine({ label, value, color, colors }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
      <Text style={{ color: colors.textMuted, fontSize: 13 }}>{label}</Text>
      <Text style={{ color, fontSize: 13, fontWeight: '700' }}>{value}</Text>
    </View>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    topBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.outline,
    },
    backText: { color: colors.primary, fontSize: 15, fontWeight: '600', width: 56 },
    topTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing.md, gap: Spacing.md, paddingBottom: 36 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { color: colors.text, fontSize: 20, fontWeight: '800', flex: 1 },
    closedBadge: {
      backgroundColor: colors.incomeContainer,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    closedBadgeText: { color: colors.income, fontSize: 11, fontWeight: '800' },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      gap: Spacing.xs,
    },
    cardTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    cardSub: { color: colors.textMuted, fontSize: 12 },
    divider: { height: 1, backgroundColor: colors.outline, marginVertical: 4 },
    autoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 6,
      gap: Spacing.sm,
    },
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: colors.outline,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
    checkmark: { color: colors.onPrimary, fontSize: 13, fontWeight: '800' },
    autoMid: { flex: 1 },
    autoName: { color: colors.text, fontSize: 14, fontWeight: '600' },
    autoSub: { color: colors.textMuted, fontSize: 12 },
    autoRight: { alignItems: 'flex-end' },
    autoSuggested: { color: colors.text, fontSize: 14, fontWeight: '700' },
    autoDelta: { fontSize: 11, fontWeight: '700' },
    statusText: { fontSize: 13, fontWeight: '700', marginTop: 4 },
    primaryBtn: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 13,
      alignItems: 'center',
      marginTop: Spacing.xs,
    },
    disabledBtn: { opacity: 0.5 },
    primaryBtnText: { color: colors.onPrimary, fontSize: 14, fontWeight: '700' },
    outlinedBtn: {
      borderWidth: 1,
      borderColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 13,
      alignItems: 'center',
    },
    outlinedBtnText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  });
