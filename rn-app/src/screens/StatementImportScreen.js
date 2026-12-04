import React, { useMemo, useState } from 'react';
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
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import { ChevronRight, FileDown, FileUp } from 'lucide-react-native';
import { ModalHeader } from '../components';
import { BuddyAvatar } from '../ui/BuddyMoodCard';
import Card from '../ui/Card';
import MoneyText from '../ui/MoneyText';
import { useTheme } from '../ui/theme';
import { triggerLightHaptic } from '../utils/haptics';
import { parseRupeesToPaise } from '../utils/moneyFormatter';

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
  const { colors, radius, space, type, font } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, radius, space, font),
    [colors, radius, space, font],
  );

  const [csvText, setCsvText] = useState('');
  const [pickedFileName, setPickedFileName] = useState(null);
  const [selectedAccountId, setSelectedAccountId] = useState(accounts[0]?.id || null);
  const [statusMessage, setStatusMessage] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  const effectiveAccountId = selectedAccountId || accounts[0]?.id || null;
  const previewRows = useMemo(
    () => (effectiveAccountId ? parseStatementCsv(csvText, effectiveAccountId) : []),
    [csvText, effectiveAccountId],
  );

  const handlePickCsv = async () => {
    setErrorMsg(null);
    setStatusMessage(null);
    try {
      const [file] = await pick({
        type: [types.plainText, types.csv, types.allFiles],
      });
      if (!file?.uri) return;
      if (typeof file.size === 'number' && file.size > 5 * 1024 * 1024) {
        setErrorMsg('CSV file exceeds 5 MB limit.');
        return;
      }
      const response = await fetch(file.uri);
      const text = await response.text();
      setCsvText(text);
      setPickedFileName(file.name || 'statement.csv');
    } catch (err) {
      if (isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED) {
        return;
      }
      setErrorMsg(err.message || 'Could not read CSV file');
    }
  };

  const handleImport = async () => {
    if (previewRows.length === 0) return;
    await onImportTransactions(previewRows);
    triggerLightHaptic();
    setStatusMessage(
      `Imported ${previewRows.length} entry(s). Unmatched expenses are in Pending Inbox.`,
    );
    setCsvText('');
    setPickedFileName(null);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <ModalHeader
          title="Import Statement"
          onBack={onClose}
          rightLabel="Sample"
          onRightPress={() => {
            setCsvText(SAMPLE_CSV);
            setPickedFileName('sample_statement.csv');
          }}
        />

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Card style={{ backgroundColor: colors.companionBg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <BuddyAvatar mood="happy" size={44} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.label, { color: colors.companionText }]}>CSV GUIDE</Text>
                <Text style={[type.caption, { color: colors.companionText, lineHeight: 17 }]}>
                  Export a CSV from your bank app, pick it below, and we'll preview every row before saving.
                </Text>
              </View>
            </View>
          </Card>

          <Card>
            <Text style={[type.label, { color: colors.textMuted, marginBottom: space.sm }]}>
              Target Account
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
          </Card>

          <Text style={[type.label, { color: colors.textMuted }]}>CHOOSE A FILE</Text>

          <Card onPress={handlePickCsv} style={styles.actionRowCard}>
            <View style={[styles.actionIcon, { backgroundColor: colors.warningSoft }]}>
              <FileUp size={18} color={colors.warning} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[type.body, { color: colors.text, fontFamily: font.bold }]}>
                {pickedFileName ? `Selected: ${pickedFileName}` : 'Pick a .csv file'}
              </Text>
              <Text style={[type.caption, { color: colors.textMuted }]}>
                From Files · Downloads · Drive
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </Card>

          <Card
            onPress={() => {
              setCsvText(SAMPLE_CSV);
              setPickedFileName('sample_statement.csv');
              setStatusMessage(null);
              setErrorMsg(null);
            }}
            style={styles.actionRowCard}>
            <View style={[styles.actionIcon, { backgroundColor: colors.surfaceAlt }]}>
              <FileDown size={18} color={colors.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[type.body, { color: colors.text, fontFamily: font.bold }]}>
                Load sample template
              </Text>
              <Text style={[type.caption, { color: colors.textMuted }]}>
                Filled-in example you can inspect or edit
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </Card>

          <Card>
            <Text style={[type.label, { color: colors.textMuted, marginBottom: space.sm }]}>
              WHAT YOUR CSV NEEDS
            </Text>
            {[
              { name: 'Date', tag: 'REQUIRED', desc: 'e.g. 2026-12-01' },
              { name: 'Description', tag: 'REQUIRED', desc: 'Merchant or narration text' },
              { name: 'Amount', tag: 'REQUIRED', desc: 'Positive number in ₹' },
              { name: 'Type', tag: 'OPTIONAL', desc: 'DEBIT or CREDIT (defaults to DEBIT)' },
            ].map((spec, idx) => (
              <View
                key={spec.name}
                style={[
                  styles.specRow,
                  idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                ]}>
                <View style={{ width: 110, gap: 4 }}>
                  <Text style={[type.caption, { color: colors.text, fontFamily: font.bold }]}>
                    {spec.name}
                  </Text>
                  <View
                    style={[
                      styles.specPill,
                      {
                        backgroundColor:
                          spec.tag === 'REQUIRED' ? colors.expenseSoft : colors.surfaceAlt,
                      },
                    ]}>
                    <Text
                      style={{
                        fontSize: 9.5,
                        fontFamily: font.extrabold,
                        color: spec.tag === 'REQUIRED' ? colors.expense : colors.textMuted,
                      }}>
                      {spec.tag}
                    </Text>
                  </View>
                </View>
                <Text style={[type.caption, { color: colors.textMuted, flex: 1 }]}>
                  {spec.desc}
                </Text>
              </View>
            ))}

            <View style={[styles.exampleBox, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[type.label, { color: colors.textMuted, marginBottom: 4 }]}>
                EXAMPLE FORMAT
              </Text>
              <Text style={[styles.exampleCode, { color: colors.text }]}>
                {SAMPLE_CSV}
              </Text>
            </View>

            <TextInput
              style={[styles.csvInput, { marginTop: space.md }]}
              multiline
              value={csvText}
              onChangeText={t => {
                setCsvText(t);
                setStatusMessage(null);
              }}
              placeholder="Or paste CSV rows here..."
              placeholderTextColor={colors.textMuted}
              textAlignVertical="top"
            />
          </Card>

          {previewRows.length > 0 && (
            <Card>
              <Text style={[type.heading, { color: colors.text, marginBottom: space.sm }]}>
                Preview ({previewRows.length} rows)
              </Text>
              {previewRows.slice(0, 6).map((row, idx) => (
                <View key={idx} style={styles.rowBetween}>
                  <Text style={[type.body, { color: colors.text, flex: 1, paddingRight: 8 }]}>
                    {row.merchant}
                  </Text>
                  <MoneyText
                    paise={row.direction === 'IN' ? row.amountPaise : -row.amountPaise}
                    showSign
                    style={[
                      type.body,
                      {
                        color: row.direction === 'IN' ? colors.income : colors.expense,
                        fontFamily: font.bold,
                      },
                    ]}
                  />
                </View>
              ))}
            </Card>
          )}

          {statusMessage ? (
            <Text style={[type.caption, { color: colors.income, fontFamily: font.bold }]}>
              {statusMessage}
            </Text>
          ) : null}
          {errorMsg ? (
            <Text style={[type.caption, { color: colors.expense, fontFamily: font.bold }]}>
              {errorMsg}
            </Text>
          ) : null}

          <Pressable
            style={[styles.primaryBtn, previewRows.length === 0 && styles.disabledBtn]}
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

const createStyles = (colors, radius, space, font) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.bg },
    content: { padding: space.lg, gap: space.lg, paddingBottom: 40 },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceAlt,
    },
    chipActive: { backgroundColor: colors.primarySoft },
    chipText: { color: colors.textMuted, fontSize: 13, fontFamily: font.semibold },
    chipTextActive: { color: colors.primary, fontFamily: font.bold },
    pickBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primarySoft,
      borderRadius: radius.md,
      paddingVertical: 13,
      marginBottom: space.md,
    },
    pickBtnText: { color: colors.primary, fontSize: 14, fontFamily: font.bold },
    csvInput: {
      minHeight: 110,
      backgroundColor: colors.surfaceAlt,
      borderRadius: radius.md,
      padding: 12,
      color: colors.text,
      fontSize: 12.5,
      fontFamily: 'monospace',
    },
    rowBetween: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 5,
    },
    primaryBtn: {
      backgroundColor: colors.primary,
      borderRadius: radius.md,
      paddingVertical: 14,
      alignItems: 'center',
    },
    disabledBtn: { opacity: 0.5 },
    primaryBtnText: { color: colors.onPrimary, fontSize: 15, fontFamily: font.bold },
    actionRowCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: space.md,
    },
    actionIcon: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    specRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
      gap: 8,
    },
    specPill: {
      alignSelf: 'flex-start',
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 6,
    },
    exampleBox: {
      marginTop: space.md,
      borderRadius: radius.md,
      padding: 12,
    },
    exampleCode: {
      fontSize: 11.5,
      fontFamily: 'monospace',
      lineHeight: 18,
    },
  });
