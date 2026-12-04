import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import Text from '../ui/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState, ModalHeader } from '../components';
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import { VaultEmptyIllustration } from '../ui/Illustrations';
import { formatPaiseToRupees, parseRupeesToPaise } from '../utils/moneyFormatter';

function computeMonthlyEmiPaise(principalPaise, annualRatePct, tenureMonths) {
  if (!principalPaise || !tenureMonths || tenureMonths <= 0) return 0;
  if (!annualRatePct || annualRatePct <= 0) {
    return Math.round(principalPaise / tenureMonths);
  }
  const r = annualRatePct / 12 / 100;
  const factor = Math.pow(1 + r, tenureMonths);
  return Math.round((principalPaise * r * factor) / (factor - 1));
}

function computeFdMaturityPaise(principalPaise, annualRatePct, tenureMonths) {
  if (!principalPaise || !tenureMonths || tenureMonths <= 0) return principalPaise || 0;
  // Quarterly compounding (standard Indian bank FD)
  const years = tenureMonths / 12;
  const rate = (annualRatePct || 0) / 100;
  return Math.round(principalPaise * Math.pow(1 + rate / 4, 4 * years));
}

export default function LoansAndFdsScreen({
  visible,
  loans = [],
  fixedDeposits = [],
  isPrivacy,
  onClose,
  onAddLoan,
  onAddFd,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [tab, setTab] = useState('LOANS'); // LOANS | FDS
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [principalInput, setPrincipalInput] = useState('');
  const [rateInput, setRateInput] = useState('8.5');
  const [tenureInput, setTenureInput] = useState('12');
  const [error, setError] = useState(null);

  const mask = paise => (isPrivacy ? '₹ ••••••' : formatPaiseToRupees(paise));

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Enter a name');
      return;
    }
    try {
      const principalPaise = parseRupeesToPaise(principalInput, false);
      const ratePct = Number.parseFloat(rateInput || '0') || 0;
      const tenureMonths = Math.max(1, Number.parseInt(tenureInput || '12', 10) || 12);

      if (tab === 'LOANS') {
        const emiPaise = computeMonthlyEmiPaise(principalPaise, ratePct, tenureMonths);
        await onAddLoan({ name: name.trim(), principalPaise, ratePct, tenureMonths, emiPaise });
      } else {
        const maturityPaise = computeFdMaturityPaise(principalPaise, ratePct, tenureMonths);
        await onAddFd({ name: name.trim(), principalPaise, ratePct, tenureMonths, maturityPaise });
      }

      setName('');
      setPrincipalInput('');
      setError(null);
      setShowAdd(false);
    } catch (err) {
      setError(err.message || 'Invalid details');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <ModalHeader
          title="Loans & Fixed Deposits"
          onBack={onClose}
          rightLabel="+ Add"
          onRightPress={() => setShowAdd(true)}
        />

        <View style={styles.tabRow}>
          {[
            { key: 'LOANS', label: `Loans (${loans.length})` },
            { key: 'FDS', label: `Fixed Deposits (${fixedDeposits.length})` },
          ].map(t => (
            <Pressable
              key={t.key}
              style={[styles.tabPill, tab === t.key && styles.tabPillActive]}
              onPress={() => setTab(t.key)}>
              <Text style={[styles.tabPillText, tab === t.key && styles.tabPillTextActive]}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {tab === 'LOANS' ? (
            loans.length === 0 ? (
              <EmptyState
                illustration={<VaultEmptyIllustration size={84} />}
                title="No loans tracked yet"
                subtitle="Add a loan to calculate monthly EMIs and track total debt."
                actionLabel="Add Loan"
                onAction={() => setShowAdd(true)}
                colors={colors}
              />
            ) : (
              loans.map(loan => (
                <View key={loan.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{loan.name}</Text>
                    <Text style={[styles.badgeText, { color: colors.expense }]}>
                      EMI {mask(loan.emiPaise)}/mo
                    </Text>
                  </View>
                  <Text style={styles.cardSub}>
                    Principal {mask(loan.principalPaise)} · {loan.ratePct}% p.a. · {loan.tenureMonths} mos
                  </Text>
                </View>
              ))
            )
          ) : fixedDeposits.length === 0 ? (
            <EmptyState
              illustration={<VaultEmptyIllustration size={84} />}
              title="No fixed deposits yet"
              subtitle="Track maturity amounts, interest rates, and deposit tenure."
              actionLabel="Add Fixed Deposit"
              onAction={() => setShowAdd(true)}
              colors={colors}
            />
          ) : (
            fixedDeposits.map(fd => (
              <View key={fd.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{fd.name}</Text>
                  <Text style={[styles.badgeText, { color: colors.income }]}>
                    Maturity {mask(fd.maturityPaise)}
                  </Text>
                </View>
                <Text style={styles.cardSub}>
                  Deposit {mask(fd.principalPaise)} · {fd.ratePct}% p.a. · {fd.tenureMonths} mos
                </Text>
              </View>
            ))
          )}
        </ScrollView>

        <Modal visible={showAdd} animationType="slide" onRequestClose={() => setShowAdd(false)}>
          <SafeAreaView style={styles.safeArea}>
            <View style={styles.topBar}>
              <Pressable onPress={() => setShowAdd(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Text style={styles.title}>
                {tab === 'LOANS' ? 'New Loan' : 'New Fixed Deposit'}
              </Text>
              <Pressable onPress={handleSave}>
                <Text style={styles.addText}>Save</Text>
              </Pressable>
            </View>
            <View style={styles.formBody}>
              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder={tab === 'LOANS' ? 'e.g. Home Loan' : 'e.g. HDFC 1-Yr FD'}
                placeholderTextColor={colors.textMuted}
              />
              <Text style={styles.label}>Principal Amount (₹)</Text>
              <TextInput
                style={styles.input}
                value={principalInput}
                onChangeText={setPrincipalInput}
                keyboardType="decimal-pad"
                placeholder="e.g. 500000"
                placeholderTextColor={colors.textMuted}
              />
              <Text style={styles.label}>Annual Interest Rate (%)</Text>
              <TextInput
                style={styles.input}
                value={rateInput}
                onChangeText={setRateInput}
                keyboardType="decimal-pad"
                placeholder="8.5"
                placeholderTextColor={colors.textMuted}
              />
              <Text style={styles.label}>Tenure (Months)</Text>
              <TextInput
                style={styles.input}
                value={tenureInput}
                onChangeText={t => setTenureInput(t.replace(/\D/g, ''))}
                keyboardType="number-pad"
                placeholder="12"
                placeholderTextColor={colors.textMuted}
              />
              {error ? <Text style={styles.errorText}>{error}</Text> : null}
            </View>
          </SafeAreaView>
        </Modal>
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
    backText: { color: colors.primary, fontSize: 15, fontWeight: '600' },
    cancelText: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
    title: { color: colors.text, fontSize: 17, fontWeight: '800' },
    addText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
    tabRow: {
      flexDirection: 'row',
      gap: Spacing.xs,
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.sm,
    },
    tabPill: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
    },
    tabPillActive: { backgroundColor: colors.primaryContainer, borderColor: colors.primary },
    tabPillText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
    tabPillTextActive: { color: colors.onPrimaryContainer },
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
    badgeText: { fontSize: 13, fontWeight: '800' },
    cardSub: { color: colors.textMuted, fontSize: 12 },
    emptyText: { color: colors.textMuted, fontSize: 14, textAlign: 'center', marginTop: 48 },
    formBody: { padding: Spacing.md, gap: Spacing.sm },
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
    errorText: { color: colors.expense, fontSize: 13, fontWeight: '600', marginTop: 4 },
  });
