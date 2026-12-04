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
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import { formatPaiseToRupees, parseRupeesToPaise } from '../utils/moneyFormatter';

const SAMPLE_CSV = `Date,Description,Amount,Type
2026-12-01,Swiggy Order,450.00,DEBIT
2026-12-02,Metro Rail Recharge,300.00,DEBIT
2026-12-03,Freelance Payout,15000.00,CREDIT`;

function parseStatementCsv(csvText, accountId) {
  const lines = csvText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const parsed = [];
  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split(',').map(c => c.trim());
    if (cols.length < 3) continue;
    // Skip header row
    if (i === 0 && cols[0].toLowerCase().includes('date')) continue;

    const [dateStr, desc, amtStr, typeStr = 'DEBIT'] = cols;
    let amountPaise = 0;
    try {
      amountPaise = parseRupeesToPaise(amtStr, false);
    } catch {
      continue;
    }

    const isCredit =
      typeStr.toUpperCase().includes('CREDIT') || typeStr.toUpperCase() === 'IN';
    const parsedDate = Date.parse(dateStr);
    const occurredAt = Number.isNaN(parsedDate) ? Date.now() : parsedDate;

    parsed.push({
      accountId,
      kind: isCredit ? 'INCOME' : 'EXPENSE',
      direction: isCredit ? 'IN' : 'OUT',
      amountPaise,
      merchant: desc || 'Imported Entry',
      occurredAt,
    });
  }
  return parsed;
}

export default function StatementImportScreen({
  visible,
  accounts = [],
  onClose,
  onImportTransactions,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [csvText, setCsvText] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState(accounts[0]?.id || null);
  const [statusMessage, setStatusMessage] = useState(null);

  const effectiveAccountId = selectedAccountId || accounts[0]?.id || null;
  const previewRows = useMemo(
    () => (effectiveAccountId ? parseStatementCsv(csvText, effectiveAccountId) : []),
    [csvText, effectiveAccountId],
  );

  const handleImport = async () => {
    if (previewRows.length === 0) return;
    await onImportTransactions(previewRows);
    setStatusMessage(
      `Imported ${previewRows.length} transaction(s). Unmatched expenses are in Pending Inbox.`,
    );
    setCsvText('');
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Text style={styles.title}>Statement Importer</Text>
          <Pressable onPress={() => setCsvText(SAMPLE_CSV)}>
            <Text style={styles.sampleText}>Sample</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>Target Account</Text>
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

          <Text style={styles.label}>Paste CSV (Date, Description, Amount, Type)</Text>
          <TextInput
            style={styles.csvInput}
            multiline
            value={csvText}
            onChangeText={t => {
              setCsvText(t);
              setStatusMessage(null);
            }}
            placeholder="2026-12-01,Swiggy Order,450.00,DEBIT"
            placeholderTextColor={colors.textMuted}
            textAlignVertical="top"
          />

          {previewRows.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Preview ({previewRows.length} rows)
              </Text>
              {previewRows.slice(0, 6).map((row, idx) => (
                <View key={idx} style={styles.rowBetween}>
                  <Text style={styles.previewName}>{row.merchant}</Text>
                  <Text
                    style={[
                      styles.previewAmt,
                      {
                        color:
                          row.direction === 'IN' ? colors.income : colors.expense,
                      },
                    ]}>
                    {row.direction === 'IN' ? '+' : '-'}
                    {formatPaiseToRupees(row.amountPaise)}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {statusMessage ? (
            <Text style={[styles.statusText, { color: colors.income }]}>
              {statusMessage}
            </Text>
          ) : null}

          <Pressable
            style={[
              styles.primaryBtn,
              previewRows.length === 0 && styles.disabledBtn,
            ]}
            disabled={previewRows.length === 0}
            onPress={handleImport}>
            <Text style={styles.primaryBtnText}>
              Import {previewRows.length} Transaction(s)
            </Text>
          </Pressable>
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
    backText: { color: colors.primary, fontSize: 15, fontWeight: '600' },
    title: { color: colors.text, fontSize: 17, fontWeight: '800' },
    sampleText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
    content: { padding: Spacing.md, gap: Spacing.sm, paddingBottom: 36 },
    label: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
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
    csvInput: {
      minHeight: 140,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
      borderRadius: 12,
      padding: 12,
      color: colors.text,
      fontSize: 13,
      fontFamily: 'monospace',
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      gap: 6,
    },
    cardTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
    rowBetween: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    previewName: { color: colors.text, fontSize: 13, flex: 1, paddingRight: 8 },
    previewAmt: { fontSize: 13, fontWeight: '700' },
    statusText: { fontSize: 13, fontWeight: '700' },
    primaryBtn: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 4,
    },
    disabledBtn: { opacity: 0.5 },
    primaryBtnText: { color: colors.onPrimary, fontSize: 15, fontWeight: '700' },
  });
