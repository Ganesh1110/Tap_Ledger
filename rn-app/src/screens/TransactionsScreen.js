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
import { DEFAULT_CATEGORIES } from '../data/referenceCategories';
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import { formatPaiseToRupees } from '../utils/moneyFormatter';

export default function TransactionsScreen({
  transactions = [],
  accounts = [],
  categories = DEFAULT_CATEGORIES,
  isPrivacy,
  onOpenManualEntry,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [query, setQuery] = useState('');
  const [filterKind, setFilterKind] = useState('ALL');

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
        <Text style={styles.title}>Transactions</Text>
        <Pressable style={styles.addBtn} onPress={onOpenManualEntry}>
          <Text style={styles.addBtnText}>+ Add</Text>
        </Pressable>
      </View>

      <TextInput
        style={styles.search}
        value={query}
        onChangeText={setQuery}
        placeholder="Search merchant, category, account..."
        placeholderTextColor={colors.textMuted}
      />

      <View style={styles.filterRow}>
        {['ALL', 'EXPENSE', 'INCOME'].map(f => (
          <Pressable
            key={f}
            style={[styles.filterChip, filterKind === f && styles.filterActive]}
            onPress={() => setFilterKind(f)}>
            <Text style={[styles.filterText, filterKind === f && styles.filterTextActive]}>
              {f === 'ALL' ? 'All' : f === 'EXPENSE' ? 'Expenses' : 'Income'}
            </Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={item => String(item.id)}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No transactions yet</Text>
            <Text style={styles.emptySub}>
              Tap "+ Add" to record your first expense or income.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const isIncome = item.direction === 'IN' || item.kind === 'INCOME';
          const dateStr = new Date(item.occurredAt || item.createdAt).toLocaleDateString();
          const subtitle = [
            categoryMap[item.categoryId] || (isIncome ? 'Income' : 'Uncategorized'),
            accountMap[item.accountId] || 'Account',
            dateStr,
          ].join(' · ');

          return (
            <View style={styles.txCard}>
              <View style={styles.txLeft}>
                <Text style={styles.txMerchant}>{item.merchant || 'Transaction'}</Text>
                <Text style={styles.txSub}>{subtitle}</Text>
              </View>
              <Text
                style={[
                  styles.txAmount,
                  { color: isIncome ? colors.income : colors.expense },
                ]}>
                {isPrivacy
                  ? '₹ ••••'
                  : formatPaiseToRupees(
                      isIncome ? item.amountPaise : -item.amountPaise,
                      { showSign: true },
                    )}
              </Text>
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
    addBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
    },
    addBtnText: { color: colors.onPrimary, fontSize: 13, fontWeight: '700' },
    search: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 14,
    },
    filterRow: { flexDirection: 'row', gap: Spacing.xs },
    filterChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
    },
    filterActive: { backgroundColor: colors.primaryContainer, borderColor: colors.primary },
    filterText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
    filterTextActive: { color: colors.onPrimaryContainer },
    listContent: { gap: Spacing.xs, paddingBottom: 32 },
    txCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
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
    txAmount: { fontSize: 15, fontWeight: '800' },
    emptyBox: { paddingVertical: 48, alignItems: 'center', gap: 6 },
    emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    emptySub: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  });
