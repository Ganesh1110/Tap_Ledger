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
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import { parseRupeesToPaise } from '../utils/moneyFormatter';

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
  const [selectedCategoryId, setSelectedCategoryId] = useState(
    activeCategories[0]?.id || DEFAULT_CATEGORIES[0].id,
  );
  const [error, setError] = useState(null);

  const effectiveAccountId = selectedAccountId || accounts[0]?.id || null;

  const handleSave = async () => {
    try {
      const amountPaise = parseRupeesToPaise(amountInput, false);
      if (!effectiveAccountId) {
        setError('No account available.');
        return;
      }
      await onSaveTransaction({
        kind,
        direction: kind === 'INCOME' ? 'IN' : 'OUT',
        amountPaise,
        merchant: merchant.trim() || (kind === 'INCOME' ? 'Income' : 'Expense'),
        accountId: effectiveAccountId,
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
          <Pressable onPress={onClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Text style={styles.title}>Log Transaction</Text>
          <Pressable onPress={handleSave}>
            <Text style={styles.saveText}>Save</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.segmentRow}>
            {['EXPENSE', 'INCOME'].map(k => (
              <Pressable
                key={k}
                style={[styles.segmentBtn, kind === k && styles.segmentActive]}
                onPress={() => setKind(k)}>
                <Text style={[styles.segmentText, kind === k && styles.segmentTextActive]}>
                  {k === 'EXPENSE' ? 'Expense' : 'Income'}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Amount (₹)</Text>
          <TextInput
            style={styles.input}
            value={amountInput}
            onChangeText={t => {
              setAmountInput(t);
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="e.g. 450"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Merchant / Description</Text>
          <TextInput
            style={styles.input}
            value={merchant}
            onChangeText={setMerchant}
            placeholder="e.g. Swiggy, Salary, Rent"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Account</Text>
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

          {kind === 'EXPENSE' && (
            <>
              <Text style={styles.label}>Category</Text>
              <View style={styles.chipWrap}>
                {activeCategories.map(cat => {
                  const active = selectedCategoryId === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setSelectedCategoryId(cat.id)}>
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
    cancelText: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
    title: { color: colors.text, fontSize: 16, fontWeight: '700' },
    saveText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
    content: { padding: Spacing.md, gap: Spacing.sm },
    segmentRow: { flexDirection: 'row', gap: Spacing.xs, marginBottom: Spacing.xs },
    segmentBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.outline,
      backgroundColor: colors.surface,
      alignItems: 'center',
    },
    segmentActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    segmentText: { color: colors.text, fontWeight: '700' },
    segmentTextActive: { color: colors.onPrimary },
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
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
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
    error: { color: colors.expense, fontSize: 13, fontWeight: '600', marginTop: 6 },
  });
