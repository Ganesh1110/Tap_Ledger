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
import { ModalHeader } from '../components';
import { AccountType } from '../data/referenceCategories';
import Card from '../ui/Card';
import DonutChart from '../ui/DonutChart';
import MoneyText from '../ui/MoneyText';
import SparklineChart from '../ui/SparklineChart';
import { useTheme } from '../ui/theme';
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
  const { colors, radius, space, type: textType, font } = useTheme();
  const styles = useMemo(() => createStyles(colors, radius, space, font), [colors, radius, space, font]);

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState(AccountType.BANK);
  const [balanceInput, setBalanceInput] = useState('0');
  const [last4, setLast4] = useState('');
  const [error, setError] = useState(null);

  const summaries = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions],
  );
  const netWorth = useMemo(() => computeNetWorth(summaries), [summaries]);

  const assetTypeSlices = useMemo(() => {
    const byType = {};
    for (const acc of summaries) {
      if (acc.currentBalancePaise <= 0) continue;
      const label = (acc.type || 'OTHER').replace('_', ' ');
      byType[label] = (byType[label] || 0) + acc.currentBalancePaise;
    }
    const palette = ['#2D6A4F', '#2563EB', '#D97706', '#7C3AED', '#EC4899'];
    return Object.entries(byType).map(([label, value], idx) => ({
      key: label,
      label,
      value,
      color: palette[idx % palette.length],
    }));
  }, [summaries]);

  const sparkValues = useMemo(() => {
    const base = Math.max(0, netWorth.netWorthPaise);
    const opening = summaries.reduce((s, a) => s + (a.openingBalancePaise || 0), 0);
    return [opening, Math.round((opening + base) / 2), base];
  }, [netWorth.netWorthPaise, summaries]);

  const mask = paise => (isPrivacy ? '₹ ••••••' : formatPaiseToRupees(paise));

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Account name is required');
      return;
    }
    try {
      const parsed = parseRupeesToPaise(balanceInput || '0', true);
      const openingBalancePaise =
        accountType === AccountType.CREDIT_CARD ? -Math.abs(parsed) : parsed;
      await onAddAccount({
        name: name.trim(),
        type: accountType,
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
        <ModalHeader
          title="Accounts & Cards"
          onBack={onClose}
          rightLabel="+ Add"
          onRightPress={() => setShowAdd(true)}
        />
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>

      <View style={[styles.espressoHero, { backgroundColor: colors.heroBg }]}>
        <Text style={[textType.label, { color: colors.heroMuted }]}>NET WORTH</Text>
        <MoneyText
          paise={netWorth.netWorthPaise}
          masked={isPrivacy}
          showPaise={false}
          style={[textType.display, { color: colors.heroText, marginTop: 2 }]}
        />
        <Text style={[textType.caption, { color: colors.heroMuted, marginBottom: 8 }]}>
          Across {summaries.length} account{summaries.length === 1 ? '' : 's'}
        </Text>
        <SparklineChart values={sparkValues} color={colors.heroGold} height={48} />
      </View>

      <View style={styles.pairRow}>
        <Card style={styles.pairCard}>
          <Text style={[textType.label, { color: colors.textMuted }]}>ASSETS</Text>
          <MoneyText
            paise={netWorth.assetsPaise}
            masked={isPrivacy}
            showPaise={false}
            style={[textType.title, { color: colors.income, marginTop: 4 }]}
          />
          <Text style={[textType.caption, { color: colors.textMuted, marginTop: 2 }]}>
            {summaries.filter(a => a.currentBalancePaise >= 0).length} account(s)
          </Text>
        </Card>
        <Card style={styles.pairCard}>
          <Text style={[textType.label, { color: colors.textMuted }]}>LIABILITIES</Text>
          <MoneyText
            paise={netWorth.liabilitiesPaise}
            masked={isPrivacy}
            showPaise={false}
            style={[textType.title, { color: colors.expense, marginTop: 4 }]}
          />
          <Text style={[textType.caption, { color: colors.textMuted, marginTop: 2 }]}>
            {summaries.filter(a => a.currentBalancePaise < 0).length} debt(s)
          </Text>
        </Card>
      </View>

      <Card>
        <Text style={[textType.label, { color: colors.textMuted, marginBottom: 12 }]}>
          BY ASSET TYPE
        </Text>
        <DonutChart slices={assetTypeSlices} size={102} strokeWidth={20} />
      </Card>

      <Text style={[textType.label, { color: colors.textMuted, marginTop: 4 }]}>ACCOUNTS</Text>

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
                  style={[styles.chip, accountType === t && styles.chipActive]}
                  onPress={() => setAccountType(t)}>
                  <Text style={[styles.chipText, accountType === t && styles.chipTextActive]}>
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
              {accountType === AccountType.CREDIT_CARD ? 'Current Outstanding (₹)' : 'Opening Balance (₹)'}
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

const createStyles = (colors, radius, space, font) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: { padding: space.lg, gap: space.md, paddingBottom: 36 },
    espressoHero: {
      borderRadius: radius.lg,
      padding: space.lg,
    },
    pairRow: { flexDirection: 'row', gap: space.md },
    pairCard: { flex: 1, padding: space.md },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { color: colors.text, fontSize: 22, fontFamily: font.extrabold },
    addBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
    },
    addBtnText: { color: colors.onPrimary, fontSize: 13, fontFamily: font.bold },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
    subStat: { fontSize: 13, fontFamily: font.bold },
    accCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      padding: space.md,
      borderWidth: 1,
      borderColor: colors.border,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    accLeft: { gap: 2 },
    accName: { color: colors.text, fontSize: 15, fontFamily: font.bold },
    accSub: { color: colors.textMuted, fontSize: 12 },
    accBal: { fontSize: 15, fontFamily: font.extrabold },
    modalSafe: { flex: 1, backgroundColor: colors.bg },
    modalTopBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    cancelText: { color: colors.textMuted, fontSize: 15, fontFamily: font.semibold },
    backText: { color: colors.primary, fontSize: 15, fontFamily: font.semibold },
    modalTitle: { color: colors.text, fontSize: 16, fontFamily: font.extrabold },
    saveText: { color: colors.primary, fontSize: 15, fontFamily: font.bold },
    modalBody: { padding: space.lg, gap: space.sm },
    label: { color: colors.textMuted, fontSize: 13, fontFamily: font.semibold, marginTop: 4 },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 15,
    },
    chipRow: { flexDirection: 'row', gap: space.xs },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
    chipText: { color: colors.textMuted, fontSize: 13, fontFamily: font.semibold },
    chipTextActive: { color: colors.primary },
    error: { color: colors.expense, fontSize: 13, fontFamily: font.bold, marginTop: 4 },
  });
