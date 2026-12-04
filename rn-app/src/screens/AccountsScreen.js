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
import { AccountType } from '../data/referenceCategories';
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import { computeAccountBalances, computeNetWorth } from '../utils/budgetCalculator';
import { formatPaiseToRupees, parseRupeesToPaise } from '../utils/moneyFormatter';

export default function AccountsScreen({
  visible = true,
  accounts = [],
  transactions = [],
  isPrivacy,
  onClose,
  onAddAccount,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState(AccountType.BANK);
  const [balanceInput, setBalanceInput] = useState('0');
  const [last4, setLast4] = useState('');
  const [error, setError] = useState(null);

  const summaries = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions],
  );
  const netWorth = useMemo(() => computeNetWorth(summaries), [summaries]);

  const mask = paise => (isPrivacy ? '₹ ••••••' : formatPaiseToRupees(paise));

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Account name is required');
      return;
    }
    try {
      const parsed = parseRupeesToPaise(balanceInput || '0', true);
      const openingBalancePaise =
        type === AccountType.CREDIT_CARD ? -Math.abs(parsed) : parsed;
      await onAddAccount({
        name: name.trim(),
        type,
        identifierLast4: last4.trim() || null,
        openingBalancePaise,
        isSavings: false,
      });
      setName('');
      setBalanceInput('0');
      setLast4('');
      setError(null);
      setShowAdd(false);
    } catch (err) {
      setError(err.message || 'Invalid balance');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.modalSafe}>
        <View style={styles.modalTopBar}>
          <Pressable onPress={onClose}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Text style={styles.modalTitle}>Accounts & Cards</Text>
          <Pressable onPress={() => setShowAdd(true)}>
            <Text style={styles.saveText}>+ Add</Text>
          </Pressable>
        </View>
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Total Net Worth</Text>
        <Text style={styles.summaryValue}>{mask(netWorth.netWorthPaise)}</Text>
        <View style={styles.rowBetween}>
          <Text style={[styles.subStat, { color: colors.income }]}>
            Assets: {mask(netWorth.assetsPaise)}
          </Text>
          <Text style={[styles.subStat, { color: colors.expense }]}>
            Liabilities: {mask(netWorth.liabilitiesPaise)}
          </Text>
        </View>
      </View>

      {summaries.map(acc => {
        const isNegative = acc.currentBalancePaise < 0;
        return (
          <View key={acc.id} style={styles.accCard}>
            <View style={styles.accLeft}>
              <Text style={styles.accName}>{acc.name}</Text>
              <Text style={styles.accSub}>
                {acc.type}
                {acc.identifierLast4 ? ` · **${acc.identifierLast4}` : ''}
              </Text>
            </View>
            <Text
              style={[
                styles.accBal,
                { color: isNegative ? colors.expense : colors.income },
              ]}>
              {mask(acc.currentBalancePaise)}
            </Text>
          </View>
        );
      })}

      <Modal visible={showAdd} animationType="slide" onRequestClose={() => setShowAdd(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalTopBar}>
            <Pressable onPress={() => setShowAdd(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Text style={styles.modalTitle}>Add Account</Text>
            <Pressable onPress={handleSave}>
              <Text style={styles.saveText}>Save</Text>
            </Pressable>
          </View>
          <View style={styles.modalBody}>
            <Text style={styles.label}>Account Type</Text>
            <View style={styles.chipRow}>
              {[AccountType.BANK, AccountType.CASH, AccountType.CREDIT_CARD].map(t => (
                <Pressable
                  key={t}
                  style={[styles.chip, type === t && styles.chipActive]}
                  onPress={() => setType(t)}>
                  <Text style={[styles.chipText, type === t && styles.chipTextActive]}>
                    {t.replace('_', ' ')}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Account Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. SBI Savings"
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.label}>
              {type === AccountType.CREDIT_CARD ? 'Current Outstanding (₹)' : 'Opening Balance (₹)'}
            </Text>
            <TextInput
              style={styles.input}
              value={balanceInput}
              onChangeText={setBalanceInput}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.label}>Last 4 Digits (Optional)</Text>
            <TextInput
              style={styles.input}
              value={last4}
              onChangeText={t => setLast4(t.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              placeholder="1234"
              placeholderTextColor={colors.textMuted}
            />

            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
        </SafeAreaView>
      </Modal>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing.md, gap: Spacing.sm, paddingBottom: 36 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { color: colors.text, fontSize: 22, fontWeight: '800' },
    addBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
    },
    addBtnText: { color: colors.onPrimary, fontSize: 13, fontWeight: '700' },
    summaryCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      gap: 6,
    },
    summaryLabel: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
    summaryValue: { color: colors.text, fontSize: 26, fontWeight: '800' },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
    subStat: { fontSize: 13, fontWeight: '700' },
    accCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    accLeft: { gap: 2 },
    accName: { color: colors.text, fontSize: 15, fontWeight: '700' },
    accSub: { color: colors.textMuted, fontSize: 12 },
    accBal: { fontSize: 15, fontWeight: '800' },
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
    backText: { color: colors.primary, fontSize: 15, fontWeight: '600' },
    modalTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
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
    chipRow: { flexDirection: 'row', gap: Spacing.xs },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
    },
    chipActive: { backgroundColor: colors.primaryContainer, borderColor: colors.primary },
    chipText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
    chipTextActive: { color: colors.onPrimaryContainer },
    error: { color: colors.expense, fontSize: 13, fontWeight: '600', marginTop: 4 },
  });
