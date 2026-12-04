import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  FileSpreadsheet,
} from 'lucide-react-native';
import { EmptyState } from '../components';
import { DEFAULT_CATEGORIES } from '../data/referenceCategories';
import Card from '../ui/Card';
import MoneyText from '../ui/MoneyText';
import SpendBarChart from '../ui/SpendBarChart';
import { TAB_BAR_SPACE, useTheme } from '../ui/theme';
import { formatIstDate, getIstDateParts } from '../utils/istDate';

export default function TransactionsScreen({
  transactions = [],
  accounts = [],
  categories = DEFAULT_CATEGORIES,
  isPrivacy,
  onOpenManualEntry,
  onOpenPendingInbox,
  onOpenStatementImport,
}) {
  const { colors, radius, space, type, font } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, radius, space, font),
    [colors, radius, space, font],
  );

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

  const last7DaysBars = useMemo(() => {
    const now = Date.now();
    const days = [];
    for (let offset = 6; offset >= 0; offset--) {
      const targetMs = now - offset * 24 * 60 * 60 * 1000;
      const target = getIstDateParts(targetMs);
      let spend = 0;
      for (const tx of transactions) {
        if (tx.status === 'IGNORED' || tx.kind !== 'EXPENSE') continue;
        const p = getIstDateParts(tx.occurredAt || tx.createdAt);
        if (p.year === target.year && p.month === target.month && p.day === target.day) {
          spend += tx.amountPaise || 0;
        }
      }
      days.push({ label: `${target.day}`, primaryPaise: spend });
    }
    return days;
  }, [transactions]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={[type.title, { color: colors.text }]}>Activity</Text>
        <Pressable style={styles.importBtn} onPress={onOpenStatementImport}>
          <FileSpreadsheet size={14} color={colors.text} />
          <Text style={styles.importBtnText}>Import CSV</Text>
        </Pressable>
      </View>

      {pendingCount > 0 && (
        <Pressable style={styles.pendingBanner} onPress={onOpenPendingInbox}>
          <Text style={styles.pendingText}>
            {pendingCount} pending item{pendingCount > 1 ? 's' : ''} need review
          </Text>
          <Text style={styles.pendingLink}>Review ›</Text>
        </Pressable>
      )}

      <TextInput
        style={styles.search}
        value={query}
        onChangeText={setQuery}
        placeholder="Search merchant, category, account..."
        placeholderTextColor={colors.textMuted}
      />

      {transactions.length > 0 && (
        <Card>
          <Text style={[type.label, { color: colors.textMuted, marginBottom: space.sm }]}>
            Last 7 Days Spend
          </Text>
          <SpendBarChart items={last7DaysBars} height={62} primaryColor={colors.primary} />
        </Card>
      )}

      <View style={styles.filterRow}>
        {[
          { key: 'ALL', label: 'All' },
          { key: 'EXPENSE', label: 'Expenses' },
          { key: 'INCOME', label: 'Income' },
          { key: 'TRANSFER', label: 'Transfers' },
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
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <Card>
            <EmptyState
              icon="⇄"
              title="No activity yet"
              subtitle="Tap + to log an expense, income, or transfer, or import a CSV statement."
              actionLabel="Log Entry"
              onAction={onOpenManualEntry}
              colors={{
                text: colors.text,
                textMuted: colors.textMuted,
                primary: colors.primary,
                onPrimary: colors.onPrimary,
                surfaceContainer: colors.surfaceAlt,
              }}
            />
          </Card>
        }
        renderItem={({ item }) => {
          const isTransfer = item.kind === 'TRANSFER';
          const isIncome = item.direction === 'IN' || item.kind === 'INCOME';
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

          const dateStr = formatIstDate(item.occurredAt || item.createdAt);
          const accText = isTransfer
            ? `${accountMap[item.accountId] || 'From'} → ${accountMap[item.toAccountId] || 'To'}`
            : accountMap[item.accountId] || 'Account';
          const catText = isTransfer
            ? 'Transfer'
            : item.status === 'PENDING'
            ? 'Needs review'
            : categoryMap[item.categoryId] || (isIncome ? 'Income' : 'Other');

          return (
            <Card padded={false} style={styles.txCard}>
              <View style={[styles.avatar, { backgroundColor: badgeBg }]}>
                {isTransfer ? (
                  <ArrowLeftRight size={17} color={badgeFg} />
                ) : isIncome ? (
                  <ArrowDownLeft size={17} color={badgeFg} />
                ) : (
                  <ArrowUpRight size={17} color={badgeFg} />
                )}
              </View>
              <View style={styles.txLeft}>
                <Text style={[type.body, { color: colors.text, fontFamily: font.semibold }]}>
                  {item.merchant || 'Transaction'}
                </Text>
                <Text style={[type.caption, { color: colors.textMuted }]}>
                  {catText} · {accText} · {dateStr}
                </Text>
              </View>
              <MoneyText
                paise={isIncome ? item.amountPaise : isTransfer ? item.amountPaise : -item.amountPaise}
                showSign={!isTransfer}
                masked={isPrivacy}
                style={[type.body, { color: badgeFg, fontFamily: font.bold }]}
              />
            </Card>
          );
        }}
      />
    </View>
  );
}

const createStyles = (colors, radius, space, font) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg, padding: space.lg, gap: space.md },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    importBtn: {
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
    importBtnText: { color: colors.text, fontSize: 12.5, fontFamily: font.bold },
    pendingBanner: {
      backgroundColor: colors.warningSoft,
      borderRadius: radius.md,
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    pendingText: { color: colors.text, fontSize: 13, fontFamily: font.bold },
    pendingLink: { color: colors.warning, fontSize: 13, fontFamily: font.extrabold },
    search: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      paddingHorizontal: 14,
      paddingVertical: 11,
      color: colors.text,
      fontSize: 14,
      fontFamily: font.medium,
    },
    filterRow: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
    filterChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
    },
    filterActive: { backgroundColor: colors.primarySoft },
    filterText: { color: colors.textMuted, fontSize: 12.5, fontFamily: font.semibold },
    filterTextActive: { color: colors.primary, fontFamily: font.bold },
    listContent: { gap: space.sm, paddingBottom: TAB_BAR_SPACE },
    txCard: {
      padding: space.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
    },
    avatar: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
    },
    txLeft: { flex: 1, paddingRight: 8, gap: 2 },
  });
