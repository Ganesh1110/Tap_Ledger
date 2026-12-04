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
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
} from 'lucide-react-native';
import { EmptyState } from '../components';
import { DEFAULT_CATEGORIES } from '../data/referenceCategories';
import Card from '../ui/Card';
import { CategoryIcon } from '../ui/CategoryIcon';
import { ReceiptEmptyIllustration } from '../ui/Illustrations';
import MoneyText from '../ui/MoneyText';
import SpendBarChart from '../ui/SpendBarChart';
import { TAB_BAR_SPACE, useTheme } from '../ui/theme';
import {
  formatIstDate,
  getIstDateParts,
  getIstTodayParts,
  MONTH_FULL,
} from '../utils/istDate';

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

  const todayIst = useMemo(() => getIstTodayParts(), []);
  const [viewMode, setViewMode] = useState('LIST'); // 'LIST' | 'CALENDAR'
  const [calYear, setCalYear] = useState(todayIst.year);
  const [calMonth, setCalMonth] = useState(todayIst.month);
  const [selectedDay, setSelectedDay] = useState(null);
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
  const categoryObjMap = useMemo(
    () => Object.fromEntries((categories || DEFAULT_CATEGORIES).map(c => [c.id, c])),
    [categories],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter(tx => {
      if (tx.status === 'IGNORED') return false;
      if (filterKind !== 'ALL' && tx.kind !== filterKind) return false;
      if (viewMode === 'CALENDAR' && selectedDay != null) {
        const p = getIstDateParts(tx.occurredAt || tx.createdAt);
        if (p.year !== calYear || p.month !== calMonth || p.day !== selectedDay) {
          return false;
        }
      }
      if (!q) return true;
      const merch = (tx.merchant || '').toLowerCase();
      const cat = (categoryMap[tx.categoryId] || '').toLowerCase();
      const acc = (accountMap[tx.accountId] || '').toLowerCase();
      return merch.includes(q) || cat.includes(q) || acc.includes(q);
    });
  }, [transactions, filterKind, query, categoryMap, accountMap, viewMode, selectedDay, calYear, calMonth]);

  const calendarGrid = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(calYear, calMonth - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(calYear, calMonth, 0)).getUTCDate();
    const daily = {};
    for (const tx of transactions) {
      if (tx.status === 'IGNORED' || tx.status === 'PENDING') continue;
      const p = getIstDateParts(tx.occurredAt || tx.createdAt);
      if (p.year !== calYear || p.month !== calMonth) continue;
      if (!daily[p.day]) daily[p.day] = { incomePaise: 0, expensePaise: 0 };
      if (tx.kind === 'INCOME' || tx.direction === 'IN') {
        daily[p.day].incomePaise += tx.amountPaise || 0;
      } else if (tx.kind === 'EXPENSE') {
        daily[p.day].expensePaise += tx.amountPaise || 0;
      }
    }
    const cells = [];
    for (let i = 0; i < firstWeekday; i++) cells.push({ empty: true, key: `e-${i}` });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, key: `d-${d}`, ...(daily[d] || { incomePaise: 0, expensePaise: 0 }) });
    }
    while (cells.length % 7 !== 0) cells.push({ empty: true, key: `t-${cells.length}` });
    return cells;
  }, [transactions, calYear, calMonth]);

  const shiftCalMonth = delta => {
    setSelectedDay(null);
    let m = calMonth + delta;
    let y = calYear;
    if (m < 1) { m = 12; y -= 1; }
    else if (m > 12) { m = 1; y += 1; }
    setCalYear(y);
    setCalMonth(m);
  };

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

      <View style={styles.segmentRow}>
        {[
          { key: 'LIST', label: 'List' },
          { key: 'CALENDAR', label: 'Calendar' },
        ].map(tab => {
          const active = viewMode === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              onPress={() => setViewMode(tab.key)}>
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {pendingCount > 0 && (
        <Pressable style={styles.pendingBanner} onPress={onOpenPendingInbox}>
          <Text style={styles.pendingText}>
            {pendingCount} pending item{pendingCount > 1 ? 's' : ''} need review
          </Text>
          <Text style={styles.pendingLink}>Review ›</Text>
        </Pressable>
      )}

      {viewMode === 'CALENDAR' ? (
        <Card style={{ padding: space.md }}>
          <View style={styles.calHeader}>
            <Pressable onPress={() => shiftCalMonth(-1)} hitSlop={8} style={styles.calNavBtn}>
              <ChevronLeft size={16} color={colors.text} />
            </Pressable>
            <Text style={[type.heading, { color: colors.text }]}>
              {MONTH_FULL[calMonth - 1]} {calYear}
            </Text>
            <Pressable onPress={() => shiftCalMonth(1)} hitSlop={8} style={styles.calNavBtn}>
              <ChevronRight size={16} color={colors.text} />
            </Pressable>
          </View>
          <View style={styles.calWeekRow}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(w => (
              <Text key={w} style={[type.caption, styles.calWeekLabel, { color: colors.textMuted }]}>
                {w}
              </Text>
            ))}
          </View>
          <View style={styles.calGrid}>
            {calendarGrid.map(cell => {
              if (cell.empty) {
                return <View key={cell.key} style={styles.calCell} />;
              }
              const isSelected = selectedDay === cell.day;
              const incRupees = Math.round((cell.incomePaise || 0) / 100);
              const expRupees = Math.round((cell.expensePaise || 0) / 100);
              return (
                <Pressable
                  key={cell.key}
                  style={[
                    styles.calCell,
                    isSelected && { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                  ]}
                  onPress={() => setSelectedDay(isSelected ? null : cell.day)}>
                  <Text
                    style={[
                      styles.calDayNum,
                      { color: isSelected ? colors.primary : colors.text },
                    ]}>
                    {cell.day}
                  </Text>
                  {incRupees > 0 ? (
                    <Text style={[styles.calAmt, { color: colors.income }]} numberOfLines={1}>
                      +{incRupees}
                    </Text>
                  ) : null}
                  {expRupees > 0 ? (
                    <Text style={[styles.calAmt, { color: colors.expense }]} numberOfLines={1}>
                      -{expRupees}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {selectedDay != null ? (
            <Pressable onPress={() => setSelectedDay(null)} style={{ marginTop: 8, alignSelf: 'flex-end' }}>
              <Text style={[type.caption, { color: colors.primary, fontFamily: font.bold }]}>
                Showing {selectedDay} {MONTH_FULL[calMonth - 1]} · Clear filter
              </Text>
            </Pressable>
          ) : null}
        </Card>
      ) : (
        <>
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
        </>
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
              illustration={<ReceiptEmptyIllustration size={84} />}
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
          const badgeFg = isTransfer
            ? colors.transfer
            : isIncome
            ? colors.income
            : colors.expense;

          const dateStr = formatIstDate(item.occurredAt || item.createdAt);
          const accText = isTransfer
            ? `${accountMap[item.accountId] || 'From'} → ${accountMap[item.toAccountId] || 'To'}`
            : accountMap[item.accountId] || 'Account';
          const catObj = categoryObjMap[item.categoryId];
          const catText = isTransfer
            ? 'Transfer'
            : item.status === 'PENDING'
            ? 'Needs review'
            : catObj?.name || (isIncome ? 'Income' : 'Other');

          return (
            <Card padded={false} style={styles.txCard}>
              <CategoryIcon
                category={catObj}
                kind={isIncome ? 'INCOME' : item.kind}
                size={38}
              />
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
    segmentRow: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceAlt,
      borderRadius: radius.md,
      padding: 4,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 7,
      borderRadius: radius.sm,
      alignItems: 'center',
    },
    segmentBtnActive: { backgroundColor: colors.surface },
    segmentText: { color: colors.textMuted, fontSize: 13, fontFamily: font.semibold },
    segmentTextActive: { color: colors.text, fontFamily: font.bold },
    calHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    calNavBtn: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    calWeekRow: { flexDirection: 'row', marginBottom: 4 },
    calWeekLabel: { flex: 1, textAlign: 'center', fontSize: 11 },
    calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
    calCell: {
      width: '14.285%',
      minHeight: 42,
      paddingVertical: 3,
      paddingHorizontal: 2,
      alignItems: 'center',
      borderRadius: 8,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    calDayNum: { fontSize: 11.5, fontFamily: font.bold },
    calAmt: { fontSize: 9, fontFamily: font.semibold },
  });
