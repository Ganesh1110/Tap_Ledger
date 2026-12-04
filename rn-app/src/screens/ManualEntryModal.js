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
import { DEFAULT_CATEGORIES } from '../data/referenceCategories';
import { DarkColors, LightColors, Radius, Spacing } from '../theme/colors';
import { CategoryIcon } from '../ui/CategoryIcon';
import { parseRupeesToPaise } from '../utils/moneyFormatter';

const KINDS = [
  { key: 'EXPENSE', label: '↗ Expense' },
  { key: 'INCOME', label: '↙ Income' },
  { key: 'TRANSFER', label: '⇄ Transfer' },
];

export default function ManualEntryModal({
  visible,
  accounts = [],
  categories = DEFAULT_CATEGORIES,
  onClose,
  onSaveTransaction,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const activeCategories = useMemo(
    () => (categories || DEFAULT_CATEGORIES).filter(c => c.isActive !== false),
    [categories],
  );

  const [kind, setKind] = useState('EXPENSE');
  const [amountInput, setAmountInput] = useState('');
  const [merchant, setMerchant] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState(accounts[0]?.id || null);
  const [selectedToAccountId, setSelectedToAccountId] = useState(accounts[1]?.id || null);
  const [selectedCategoryId, setSelectedCategoryId] = useState(
    activeCategories[0]?.id || DEFAULT_CATEGORIES[0].id,
  );
  const [error, setError] = useState(null);

  const effectiveAccountId = selectedAccountId || accounts[0]?.id || null;
  const effectiveToAccountId =
    selectedToAccountId ||
    accounts.find(a => a.id !== effectiveAccountId)?.id ||
    null;

  const handleSave = async () => {
    try {
      const amountPaise = parseRupeesToPaise(amountInput, false);
      if (!effectiveAccountId) {
        setError('No account available.');
        return;
      }
      if (kind === 'TRANSFER') {
        if (!effectiveToAccountId || effectiveToAccountId === effectiveAccountId) {
          setError('Select a different destination account for transfer.');
          return;
        }
      }

      await onSaveTransaction({
        kind,
        direction: kind === 'INCOME' ? 'IN' : 'OUT',
        amountPaise,
        merchant:
          merchant.trim() ||
          (kind === 'INCOME'
            ? 'Income'
            : kind === 'TRANSFER'
            ? 'Account Transfer'
            : 'Expense'),
        accountId: effectiveAccountId,
        toAccountId: kind === 'TRANSFER' ? effectiveToAccountId : null,
        categoryId: kind === 'EXPENSE' ? selectedCategoryId : null,
        occurredAt: Date.now(),
      });
      setAmountInput('');
      setMerchant('');
      setError(null);
      onClose();
    } catch (err) {
      setError(err.message || 'Invalid transaction details');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose} style={styles.topAction}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Text style={styles.title}>Log Entry</Text>
          <Pressable onPress={handleSave} style={styles.topActionRight}>
            <Text style={styles.saveText}>Save</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.segmentRow}>
            {KINDS.map(k => {
              const active = kind === k.key;
              return (
                <Pressable
                  key={k.key}
                  style={[styles.segmentBtn, active && styles.segmentActive]}
                  onPress={() => {
                    setKind(k.key);
                    setError(null);
                  }}>
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {k.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Amount (₹)</Text>
          <TextInput
            style={styles.amountInput}
            value={amountInput}
            onChangeText={t => {
              setAmountInput(t);
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={colors.textMuted}
          />

          <View style={styles.chipWrap}>
            {[100, 500, 1000, 5000].map(preset => (
              <Pressable
                key={preset}
                style={styles.presetChip}
                onPress={() => {
                  setAmountInput(String(preset));
                  setError(null);
                }}>
                <Text style={styles.presetChipText}>₹{preset}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>
            {kind === 'TRANSFER' ? 'Note (Optional)' : 'Merchant / Description'}
          </Text>
          <TextInput
            style={styles.input}
            value={merchant}
            onChangeText={setMerchant}
            placeholder={
              kind === 'TRANSFER'
                ? 'e.g. Credit Card Bill, Savings Move'
                : 'e.g. Swiggy, Salary, Rent'
            }
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>
            {kind === 'TRANSFER' ? 'From Account' : 'Account'}
          </Text>
          <View style={styles.chipWrap}>
            {accounts.map(acc => {
              const active = effectiveAccountId === acc.id;
              return (
                <Pressable
                  key={acc.id}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setSelectedAccountId(acc.id)}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {acc.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {kind === 'TRANSFER' && (
            <>
              <Text style={styles.label}>To Account</Text>
              <View style={styles.chipWrap}>
                {accounts
                  .filter(a => a.id !== effectiveAccountId)
                  .map(acc => {
                    const active = effectiveToAccountId === acc.id;
                    return (
                      <Pressable
                        key={acc.id}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setSelectedToAccountId(acc.id)}>
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {acc.name}
                        </Text>
                      </Pressable>
                    );
                  })}
              </View>
            </>
          )}

          {kind === 'EXPENSE' && (
            <>
              <Text style={styles.label}>Category</Text>
              <View style={styles.chipWrap}>
                {activeCategories.map(cat => {
                  const active = selectedCategoryId === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      style={[styles.chip, styles.catChip, active && styles.chipActive]}
                      onPress={() => setSelectedCategoryId(cat.id)}>
                      <CategoryIcon category={cat} size={22} iconSize={12} />
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {cat.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          {error ? <Text style={styles.error}>{error}</Text> : null}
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
    topAction: { minWidth: 64, minHeight: 40, justifyContent: 'center' },
    topActionRight: { minWidth: 64, minHeight: 40, justifyContent: 'center', alignItems: 'flex-end' },
    cancelText: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
    title: { color: colors.text, fontSize: 16, fontWeight: '800' },
    saveText: { color: colors.primary, fontSize: 15, fontWeight: '800' },
    content: { padding: Spacing.md, gap: Spacing.sm, paddingBottom: Spacing.xl },
    segmentRow: { flexDirection: 'row', gap: Spacing.xs, marginBottom: Spacing.xs },
    segmentBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderColor: colors.outline,
      backgroundColor: colors.surface,
      alignItems: 'center',
    },
    segmentActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    segmentText: { color: colors.text, fontSize: 13, fontWeight: '700' },
    segmentTextActive: { color: colors.onPrimary },
    label: { color: colors.textMuted, fontSize: 13, fontWeight: '600', marginTop: 4 },
    amountInput: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
      borderRadius: Radius.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
      color: colors.text,
      fontSize: 22,
      fontWeight: '800',
    },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
      borderRadius: Radius.md,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 15,
    },
    presetChip: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: Radius.pill,
      backgroundColor: colors.surfaceContainer,
    },
    presetChipText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: Radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
    },
    catChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingLeft: 6,
    },
    chipActive: { backgroundColor: colors.primaryContainer, borderColor: colors.primary },
    chipText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
    chipTextActive: { color: colors.onPrimaryContainer },
    error: { color: colors.expense, fontSize: 13, fontWeight: '600', marginTop: 6 },
  });
