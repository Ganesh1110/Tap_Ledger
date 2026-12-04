import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  exportLedgerBackupJson,
  restoreLedgerBackupJson,
} from '../storage/ledgerStorage';
import { DarkColors, LightColors, Spacing } from '../theme/colors';

export default function BackupRestoreScreen({
  visible,
  onClose,
  onRestored,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [backupPreview, setBackupPreview] = useState('');
  const [restoreInput, setRestoreInput] = useState('');
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);

  const handleGenerateAndShare = async () => {
    setError(null);
    try {
      const json = await exportLedgerBackupJson();
      setBackupPreview(json);
      await Share.share({
        title: 'TapLedger Backup JSON',
        message: json,
      });
      setStatus('Backup exported.');
    } catch (err) {
      setError(err.message || 'Export failed');
    }
  };

  const handleRestore = async () => {
    setError(null);
    setStatus(null);
    try {
      const nextState = await restoreLedgerBackupJson(restoreInput);
      onRestored(nextState);
      setRestoreInput('');
      setStatus('Backup restored successfully.');
    } catch (err) {
      setError(err.message || 'Invalid backup JSON');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Text style={styles.title}>Backup & Restore</Text>
          <View style={{ width: 56 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Export Ledger Backup</Text>
            <Text style={styles.cardSub}>
              Exports all accounts, categories, transactions, rules, loans, and closed periods as JSON.
            </Text>
            <Pressable style={styles.primaryBtn} onPress={handleGenerateAndShare}>
              <Text style={styles.primaryBtnText}>Export & Share JSON Backup</Text>
            </Pressable>
            {backupPreview ? (
              <TextInput
                style={styles.jsonBox}
                multiline
                editable={false}
                value={backupPreview}
              />
            ) : null}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Restore From JSON</Text>
            <Text style={styles.cardSub}>
              Paste a previously exported TapLedger JSON backup below to restore.
            </Text>
            <TextInput
              style={styles.jsonBox}
              multiline
              value={restoreInput}
              onChangeText={t => {
                setRestoreInput(t);
                setError(null);
              }}
              placeholder='{"schemaVersion": 1, "data": ...}'
              placeholderTextColor={colors.textMuted}
              textAlignVertical="top"
            />
            <Pressable
              style={[
                styles.outlinedBtn,
                !restoreInput.trim() && styles.disabledBtn,
              ]}
              disabled={!restoreInput.trim()}
              onPress={handleRestore}>
              <Text style={styles.outlinedBtnText}>Restore Backup</Text>
            </Pressable>
          </View>

          {status ? (
            <Text style={[styles.msgText, { color: colors.income }]}>{status}</Text>
          ) : null}
          {error ? (
            <Text style={[styles.msgText, { color: colors.expense }]}>{error}</Text>
          ) : null}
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
    backText: { color: colors.primary, fontSize: 15, fontWeight: '600', width: 56 },
    title: { color: colors.text, fontSize: 17, fontWeight: '800' },
    content: { padding: Spacing.md, gap: Spacing.md, paddingBottom: 36 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      gap: Spacing.sm,
    },
    cardTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    cardSub: { color: colors.textMuted, fontSize: 13 },
    jsonBox: {
      minHeight: 110,
      maxHeight: 180,
      backgroundColor: colors.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.outline,
      borderRadius: 10,
      padding: 10,
      color: colors.text,
      fontSize: 12,
      fontFamily: 'monospace',
    },
    primaryBtn: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 13,
      alignItems: 'center',
    },
    primaryBtnText: { color: colors.onPrimary, fontSize: 14, fontWeight: '700' },
    outlinedBtn: {
      borderWidth: 1,
      borderColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 12,
      alignItems: 'center',
    },
    outlinedBtnText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
    disabledBtn: { opacity: 0.5 },
    msgText: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  });
