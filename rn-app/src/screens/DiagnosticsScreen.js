import React, { useMemo } from 'react';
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
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import { computeAccountBalances } from '../utils/budgetCalculator';
import { formatPaiseToRupees } from '../utils/moneyFormatter';

export default function DiagnosticsScreen({
  visible,
  ledgerState,
  onClose,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const checks = useMemo(() => {
    const txs = ledgerState?.transactions || [];
    const accounts = ledgerState?.accounts || [];
    const categories = ledgerState?.categories || [];
    const allocations = ledgerState?.allocations || {};

    const unassignedTxs = txs.filter(t => !t.accountId && t.status !== 'IGNORED');
    const pendingTxs = txs.filter(t => t.status === 'PENDING');
    const totalAllocated = Object.values(allocations).reduce((s, v) => s + (v || 0), 0);
    const overAllocated =
      (ledgerState?.incomePaise || 0) > 0 && totalAllocated > ledgerState.incomePaise;

    const balances = computeAccountBalances(accounts, txs);
    const negativeLiquid = balances.filter(
      a => a.type !== 'CREDIT_CARD' && a.type !== 'LOAN' && a.currentBalancePaise < 0,
    );

    return [
      {
        title: 'Account Attribution',
        status: unassignedTxs.length === 0 ? 'PASS' : 'ERROR',
        detail:
          unassignedTxs.length === 0
            ? 'All transactions are bound to an account.'
            : `${unassignedTxs.length} transaction(s) missing an account.`,
      },
      {
        title: 'Pending Inbox Queue',
        status: pendingTxs.length === 0 ? 'PASS' : 'WARN',
        detail:
          pendingTxs.length === 0
            ? 'Zero pending transactions awaiting triage.'
            : `${pendingTxs.length} transaction(s) pending categorization.`,
      },
      {
        title: 'Budget vs Income',
        status: overAllocated ? 'WARN' : 'PASS',
        detail: `Allocated ${formatPaiseToRupees(totalAllocated)} vs Income ${formatPaiseToRupees(
          ledgerState?.incomePaise || 0,
        )}.`,
      },
      {
        title: 'Liquid Account Balances',
        status: negativeLiquid.length === 0 ? 'PASS' : 'WARN',
        detail:
          negativeLiquid.length === 0
            ? 'No negative liquid bank/cash balances.'
            : `${negativeLiquid.length} liquid account(s) have a negative balance.`,
      },
      {
        title: 'Ledger Inventory',
        status: 'PASS',
        detail: `${accounts.length} accounts · ${categories.length} categories · ${txs.length} txns · ${(ledgerState?.merchantRules || []).length} rules`,
      },
    ];
  }, [ledgerState]);

  const badgeColor = status => {
    if (status === 'ERROR') return colors.expense;
    if (status === 'WARN') return colors.warning;
    return colors.income;
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Text style={styles.title}>Data Integrity & Diagnostics</Text>
          <View style={{ width: 56 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {checks.map(c => (
            <View key={c.title} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{c.title}</Text>
                <Text style={[styles.badge, { color: badgeColor(c.status) }]}>
                  {c.status}
                </Text>
              </View>
              <Text style={styles.cardSub}>{c.detail}</Text>
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Modal>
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
    title: { color: colors.text, fontSize: 17, fontWeight: '800' },
    content: { padding: Spacing.md, gap: Spacing.sm, paddingBottom: 36 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      gap: 4,
    },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    cardTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
    badge: { fontSize: 12, fontWeight: '800' },
    cardSub: { color: colors.textMuted, fontSize: 13 },
  });
