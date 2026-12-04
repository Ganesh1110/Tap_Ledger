import React, { useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Delete, X } from 'lucide-react-native';
import { DEFAULT_CATEGORIES } from '../data/referenceCategories';
import { CategoryIcon } from '../ui/CategoryIcon';
import { useTheme } from '../ui/theme';
import { triggerLightHaptic } from '../utils/haptics';
import { parseRupeesToPaise } from '../utils/moneyFormatter';

const KINDS = [
  { key: 'EXPENSE', label: 'Expense' },
  { key: 'INCOME', label: 'Income' },
  { key: 'TRANSFER', label: 'Transfer' },
];

function evaluateExpression(expr) {
  const cleaned = String(expr || '').replace(/×/g, '*').replace(/÷/g, '/').trim();
  if (!cleaned) return '';
  const tokens = cleaned.match(/\d+(?:\.\d+)?|[+\-*/]/g);
  if (!tokens || tokens.length === 0) return '';
  // Respect * and / precedence first, then + and -
  const nums = [];
  const ops = [];
  for (const tok of tokens) {
    if (/^[+\-*/]$/.test(tok)) {
      ops.push(tok);
    } else {
      nums.push(parseFloat(tok));
    }
  }
  if (nums.length === 0) return '';
  let i = 0;
  while (i < ops.length) {
    if (ops[i] === '*' || ops[i] === '/') {
      const a = nums[i];
      const b = nums[i + 1] ?? 1;
      const res = ops[i] === '*' ? a * b : b === 0 ? a : a / b;
      nums.splice(i, 2, res);
      ops.splice(i, 1);
    } else {
      i += 1;
    }
  }
  let total = nums[0];
  for (let j = 0; j < ops.length; j++) {
    const b = nums[j + 1] ?? 0;
    total = ops[j] === '+' ? total + b : total - b;
  }
  if (!Number.isFinite(total) || total < 0) return '0';
  return (Math.round(total * 100) / 100).toString();
}

export default function ManualEntryModal({
  visible,
  accounts = [],
  categories = DEFAULT_CATEGORIES,
  onClose,
  onSaveTransaction,
}) {
  const { colors, radius, space, type, font } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, radius, space, font),
    [colors, radius, space, font],
  );
  const noteInputRef = useRef(null);

  const activeCategories = useMemo(
    () => (categories || DEFAULT_CATEGORIES).filter(c => c.isActive !== false),
    [categories],
  );

  const [kind, setKind] = useState('EXPENSE');
  const [amountExpr, setAmountExpr] = useState('');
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

  const hasOperator = /[+\-×÷]/.test(amountExpr);
  const evaluatedValue = useMemo(
    () => (hasOperator ? evaluateExpression(amountExpr) : amountExpr),
    [amountExpr, hasOperator],
  );

  const handleKeyPress = key => {
    setError(null);
    if (key === 'BACK') {
      setAmountExpr(prev => prev.slice(0, -1));
      return;
    }
    if (key === 'CLEAR') {
      setAmountExpr('');
      return;
    }
    if (key === '=') {
      const res = evaluateExpression(amountExpr);
      setAmountExpr(res);
      return;
    }
    if (/[+\-×÷]/.test(key)) {
      if (!amountExpr) return;
      setAmountExpr(prev =>
        /[+\-×÷]$/.test(prev) ? prev.slice(0, -1) + key : prev + key,
      );
      return;
    }
    if (key === '.') {
      const parts = amountExpr.split(/[+\-×÷]/);
      const lastPart = parts[parts.length - 1] || '';
      if (lastPart.includes('.')) return;
      setAmountExpr(prev => (lastPart === '' ? prev + '0.' : prev + '.'));
      return;
    }
    setAmountExpr(prev => (prev === '0' ? key : prev + key));
  };

  const handleSave = async () => {
    try {
      const finalStr = hasOperator ? evaluateExpression(amountExpr) : amountExpr;
      const amountPaise = parseRupeesToPaise(finalStr, false);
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
            : activeCategories.find(c => c.id === selectedCategoryId)?.name || 'Expense'),
        accountId: effectiveAccountId,
        toAccountId: kind === 'TRANSFER' ? effectiveToAccountId : null,
        categoryId: kind === 'EXPENSE' ? selectedCategoryId : null,
        occurredAt: Date.now(),
      });
      triggerLightHaptic();
      setAmountExpr('');
      setMerchant('');
      setError(null);
      onClose();
    } catch (err) {
      setError(err.message || 'Invalid transaction details');
    }
  };

  const selectedAccountName =
    accounts.find(a => a.id === effectiveAccountId)?.name || 'Account';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        {/* Top Header */}
        <View style={styles.topBar}>
          <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
            <X size={20} color={colors.text} />
          </Pressable>
          <Text style={[type.heading, { color: colors.text }]}>New transaction</Text>
          <View style={styles.closeBtn} />
        </View>

        {/* Segmented Control */}
        <View style={styles.segmentWrap}>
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
        </View>

        {/* Scrollable Category Grid + Accounts + Note */}
        <ScrollView
          style={styles.scrollBody}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled">
          {kind === 'EXPENSE' && (
            <>
              <Text style={[type.label, { color: colors.textMuted }]}>CATEGORY</Text>
              <View style={styles.catGrid}>
                {activeCategories.map(cat => {
                  const active = selectedCategoryId === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      style={[
                        styles.catTile,
                        active && {
                          borderColor: colors.expense,
                          backgroundColor: colors.expenseSoft,
                        },
                      ]}
                      onPress={() => setSelectedCategoryId(cat.id)}>
                      <CategoryIcon category={cat} size={28} iconSize={14} />
                      <Text
                        style={[
                          styles.catTileText,
                          active && { color: colors.text, fontFamily: font.bold },
                        ]}
                        numberOfLines={1}>
                        {cat.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          <Text style={[type.label, { color: colors.textMuted, marginTop: 4 }]}>
            {kind === 'TRANSFER' ? 'FROM ACCOUNT' : 'ACCOUNT'}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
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
          </ScrollView>

          {kind === 'TRANSFER' && (
            <>
              <Text style={[type.label, { color: colors.textMuted }]}>TO ACCOUNT</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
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
              </ScrollView>
            </>
          )}

          <TextInput
            ref={noteInputRef}
            style={styles.noteInput}
            value={merchant}
            onChangeText={setMerchant}
            placeholder={
              kind === 'TRANSFER'
                ? 'Note (optional, e.g. Card bill)'
                : 'Merchant or note (e.g. Swiggy, Metro)'
            }
            placeholderTextColor={colors.textMuted}
          />

          {error ? (
            <Text style={[type.caption, { color: colors.expense, fontFamily: font.bold }]}>
              {error}
            </Text>
          ) : null}
        </ScrollView>

        {/* Bottom Calculator Keypad Dock */}
        <View style={styles.keypadDock}>
          <View style={styles.amountBar}>
            <View style={{ flex: 1 }}>
              <Text style={[type.label, { color: colors.textMuted, fontSize: 10 }]}>AMOUNT</Text>
              <Text
                style={[
                  type.display,
                  {
                    fontSize: 28,
                    color:
                      kind === 'INCOME'
                        ? colors.income
                        : kind === 'TRANSFER'
                        ? colors.transfer
                        : colors.expense,
                  },
                ]}
                numberOfLines={1}>
                ₹ {amountExpr || '0'}
              </Text>
              {hasOperator && evaluatedValue ? (
                <Text style={[type.caption, { color: colors.textMuted }]}>
                  = ₹{evaluatedValue}
                </Text>
              ) : null}
            </View>
            <View style={styles.accPill}>
              <Text style={[type.caption, { color: colors.text, fontFamily: font.semibold }]}>
                {selectedAccountName}
              </Text>
            </View>
          </View>

          <View style={styles.padGrid}>
            {[
              ['1', '2', '3', '+', 'CLR'],
              ['4', '5', '6', '-', 'NOTE'],
              ['7', '8', '9', '×', 'BACK'],
              ['.', '0', '=', '÷', 'SAVE'],
            ].map((row, rIdx) => (
              <View key={`r-${rIdx}`} style={styles.padRow}>
                {row.map(key => {
                  const isSave = key === 'SAVE';
                  const isOp = ['+', '-', '×', '÷', '='].includes(key);
                  const isBack = key === 'BACK';
                  const isAction = key === 'CLR' || key === 'NOTE';
                  return (
                    <Pressable
                      key={key}
                      style={[
                        styles.padKey,
                        isOp && styles.padKeyOp,
                        isSave && { backgroundColor: colors.primary },
                      ]}
                      onPress={() => {
                        if (isSave) handleSave();
                        else if (key === 'CLR') handleKeyPress('CLEAR');
                        else if (key === 'NOTE') noteInputRef.current?.focus();
                        else handleKeyPress(key);
                      }}>
                      {isBack ? (
                        <Delete size={18} color={colors.text} />
                      ) : (
                        <Text
                          style={[
                            styles.padKeyText,
                            isAction && { fontSize: 12, color: colors.textMuted },
                            isSave && { color: colors.onPrimary, fontSize: 13, fontFamily: font.extrabold },
                          ]}>
                          {key}
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = (colors, radius, space, font) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.bg },
    topBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
    },
    closeBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    segmentWrap: { paddingHorizontal: space.lg, paddingBottom: space.sm },
    segmentRow: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceAlt,
      borderRadius: radius.md,
      padding: 4,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: radius.sm,
      alignItems: 'center',
    },
    segmentActive: { backgroundColor: colors.surface },
    segmentText: { color: colors.textMuted, fontSize: 13, fontFamily: font.semibold },
    segmentTextActive: { color: colors.text, fontFamily: font.bold },
    scrollBody: { flex: 1 },
    content: { paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.sm },
    catGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    catTile: {
      width: '31.5%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      paddingVertical: 8,
      paddingHorizontal: 8,
      borderWidth: 1.2,
      borderColor: colors.border,
    },
    catTileText: {
      flex: 1,
      color: colors.textMuted,
      fontSize: 11.5,
      fontFamily: font.semibold,
    },
    chipRow: { gap: 8 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
    chipText: { color: colors.textMuted, fontSize: 12.5, fontFamily: font.semibold },
    chipTextActive: { color: colors.primary, fontFamily: font.bold },
    noteInput: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 14,
      fontFamily: font.medium,
      marginTop: 4,
    },
    keypadDock: {
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingHorizontal: space.lg,
      paddingTop: space.sm,
      paddingBottom: space.md,
      gap: space.sm,
    },
    amountBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    accPill: {
      backgroundColor: colors.surfaceAlt,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.md,
    },
    padGrid: { gap: 6 },
    padRow: { flexDirection: 'row', gap: 6 },
    padKey: {
      flex: 1,
      height: 44,
      borderRadius: 10,
      backgroundColor: colors.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    padKeyOp: { backgroundColor: colors.surfaceAlt },
    padKeyText: { color: colors.text, fontSize: 17, fontFamily: font.bold },
  });
