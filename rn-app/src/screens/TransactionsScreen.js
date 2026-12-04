import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { EmptyState, SemanticBadge } from '../components';
import { DEFAULT_CATEGORIES } from '../data/referenceCategories';
import { DarkColors, LightColors, Radius, Spacing } from '../theme/colors';
import { formatIstDate } from '../utils/istDate';
import { formatPaiseToRupees } from '../utils/moneyFormatter';

export default function TransactionsScreen({
  transactions = [],
  accounts = [],
  categories = DEFAULT_CATEGORIES,
  isPrivacy,
  onOpenManualEntry,
  onOpenPendingInbox,
  onOpenStatementImport,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [query, setQuery] = useState('');
  const [filterKind, setFilterKind] = useState('ALL');

  const pendingCount = useMemo(
    () => transactions.filter(t => t.status === 'PENDING').length,
    [transactions],
  );

  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map(a => [a.id, a.name])),
    [accounts],
  );
  const categoryMap = useMemo(
    () => Object.fromEntries((categories || DEFAULT_CATEGORIES).map(c => [c.id, c.name])),
    [categories],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter(tx => {
      if (tx.status === 'IGNORED') return false;
      if (filterKind !== 'ALL' && tx.kind !== filterKind) return false;
      if (!q) return true;
      const merch = (tx.merchant || '').toLowerCase();
      const cat = (categoryMap[tx.categoryId] || '').toLowerCase();
      const acc = (accountMap[tx.accountId] || '').toLowerCase();
      return merch.includes(q) || cat.includes(q) || acc.includes(q);
    });
  }, [transactions, filterKind, query, categoryMap, accountMap]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Activity</Text>
        <Pressable style={styles.importBtn} onPress={onOpenStatementImport}>
          <Text style={styles.importBtnText}>Import CSV</Text>
        </Pressable>
      </View>

      {pendingCount > 0 && (
        <Pressable style={styles.pendingBanner} onPress={onOpenPendingInbox}>
          <Text style={styles.pendingText}>
            {pendingCount} pending item{pendingCount > 1 ? 's' : ''} need categorization
          </Text>
          <Text style={styles.pendingLink}>Triage ›</Text>
        </Pressable>
      )}

      <TextInput
        style={styles.search}
        value={query}
        onChangeText={setQuery}
        placeholder="Search merchant, category, account..."
        placeholderTextColor={colors.textMuted}
      />

      <View style={styles.filterRow}>
        {[
          { key: 'ALL', label: 'All' },
          { key: 'EXPENSE', label: '↗ Expenses' },
          { key: 'INCOME', label: '↙ Income' },
          { key: 'TRANSFER', label: '⇄ Transfers' },
        ].map(f => (
          <Pressable
            key={f.key}
            style={[styles.filterChip, filterKind === f.key && styles.filterActive]}
            onPress={() => setFilterKind(f.key)}>
            <Text style={[styles.filterText, filterKind === f.key && styles.filterTextActive]}>
              {f.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={item => String(item.id)}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <EmptyState
            icon="⇄"
            title="No matching activity"
            subtitle="Record a transaction or import a CSV statement to populate your ledger."
            actionLabel="Log Transaction"
            onAction={onOpenManualEntry}
            colors={colors}
          />
        }
        renderItem={({ item }) => {
          const semType =
            item.kind === 'TRANSFER'
              ? 'TRANSFER'
              : item.direction === 'IN' || item.kind === 'INCOME'
              ? 'INCOME'
              : 'EXPENSE';
          const dateStr = formatIstDate(item.occurredAt || item.createdAt);
          const accText =
            item.kind === 'TRANSFER'
              ? `${accountMap[item.accountId] || 'From'} → ${accountMap[item.toAccountId] || 'To'}`
              : accountMap[item.accountId] || 'Account';
          const catText =
            item.kind === 'TRANSFER'
              ? 'Transfer'
              : item.status === 'PENDING'
              ? 'Pending'
              : categoryMap[item.categoryId] || (semType === 'INCOME' ? 'Income' : 'Uncategorized');

          return (
            <View style={styles.txCard}>
              <View style={styles.txLeft}>
                <Text style={styles.txMerchant}>{item.merchant || 'Transaction'}</Text>
                <Text style={styles.txSub}>
                  {catText} · {accText} · {dateStr}
                </Text>
              </View>
              <View style={styles.txRight}>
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
                  {isPrivacy
                    ? '₹ ••••'
                    : formatPaiseToRupees(
                        semType === 'INCOME'
                          ? item.amountPaise
                          : semType === 'TRANSFER'
                          ? item.amountPaise
                          : -item.amountPaise,
                        { showSign: semType !== 'TRANSFER' },
                      )}
                </Text>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background, padding: Spacing.md, gap: Spacing.sm },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { color: colors.text, fontSize: 22, fontWeight: '800' },
    importBtn: {
      backgroundColor: colors.surfaceContainer,
      borderWidth: 1,
      borderColor: colors.outline,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: Radius.pill,
    },
    importBtnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    pendingBanner: {
      backgroundColor: colors.warningContainer,
      borderRadius: Radius.md,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.xs,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    pendingText: { color: colors.text, fontSize: 13, fontWeight: '700' },
    pendingLink: { color: colors.warning, fontSize: 13, fontWeight: '800' },
    search: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
      borderRadius: Radius.md,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 14,
    },
    filterRow: { flexDirection: 'row', gap: Spacing.xs, flexWrap: 'wrap' },
    filterChip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: Radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
    },
    filterActive: { backgroundColor: colors.primaryContainer, borderColor: colors.primary },
    filterText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
    filterTextActive: { color: colors.onPrimaryContainer },
    listContent: { gap: Spacing.xs, paddingBottom: 96 },
    txCard: {
      backgroundColor: colors.surface,
      borderRadius: Radius.lg,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    txLeft: { flex: 1, paddingRight: 8, gap: 2 },
    txMerchant: { color: colors.text, fontSize: 15, fontWeight: '700' },
    txSub: { color: colors.textMuted, fontSize: 12 },
    txRight: { alignItems: 'flex-end', gap: 3 },
    txAmount: { fontSize: 14, fontWeight: '800' },
  });
