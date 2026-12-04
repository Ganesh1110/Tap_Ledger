import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import { FileUp, Share2 } from 'lucide-react-native';
import { ConfirmModal, ModalHeader } from '../components';
import {
  exportLedgerBackupJson,
  hasRestoreSnapshot,
  restoreLedgerBackupJson,
  undoLastRestore,
  validateLedgerBackupJson,
  verifyMpinWithLockout,
} from '../storage/ledgerStorage';
import Card from '../ui/Card';
import { useTheme } from '../ui/theme';
import { triggerLightHaptic } from '../utils/haptics';

const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

export default function BackupRestoreScreen({
  visible,
  expectedMpin = null,
  onClose,
  onRestored,
}) {
  const { colors, radius, space, type, font } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, radius, space, font),
    [colors, radius, space, font],
  );

  const [restoreInput, setRestoreInput] = useState('');
  const [pickedName, setPickedName] = useState(null);
  const [showPaste, setShowPaste] = useState(false);
  const [showConfirmRestore, setShowConfirmRestore] = useState(false);
  const [restoreMpin, setRestoreMpin] = useState('');
  const [isCheckingMpin, setIsCheckingMpin] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (visible) {
      hasRestoreSnapshot().then(setCanUndo);
    } else {
      setRestoreMpin('');
      setError(null);
    }
  }, [visible]);

  const previewSummary = useMemo(() => {
    if (!restoreInput.trim()) return null;
    try {
      return validateLedgerBackupJson(restoreInput).summary;
    } catch {
      return null;
    }
  }, [restoreInput]);

  const handleGenerateAndShare = async () => {
    setError(null);
    try {
      const json = await exportLedgerBackupJson();
      await Share.share({
        title: 'TapLedger Backup JSON',
        message: json,
      });
      triggerLightHaptic();
      setStatus('Backup exported.');
    } catch (err) {
      setError(err.message || 'Export failed');
    }
  };

  const handlePickJson = async () => {
    setError(null);
    setStatus(null);
    try {
      const [file] = await pick({
        type: [types.json, types.plainText, types.allFiles],
      });
      if (!file?.uri) return;
      if (typeof file.size === 'number' && file.size > MAX_BACKUP_BYTES) {
        setError('Backup file is too large (max 5 MB).');
        return;
      }
      const response = await fetch(file.uri);
      const text = await response.text();
      validateLedgerBackupJson(text);
      setRestoreInput(text);
      setPickedName(file.name || 'backup.json');
    } catch (err) {
      if (isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED) {
        return;
      }
      setError(err.message || 'Could not read backup file');
    }
  };

  const handleRequestRestore = async () => {
    setError(null);
    setStatus(null);
    try {
      validateLedgerBackupJson(restoreInput);
      if (expectedMpin) {
        if (!/^\d{4}$/.test(restoreMpin)) {
          setError('Enter your 4-digit MPIN to authorize restore.');
          return;
        }
        setIsCheckingMpin(true);
        try {
          const check = await verifyMpinWithLockout(restoreMpin, expectedMpin);
          if (check.busy) return;
          if (!check.ok) {
            setRestoreMpin('');
            setError(check.errorMessage || 'Incorrect MPIN.');
            return;
          }
        } finally {
          setIsCheckingMpin(false);
        }
      }
      setShowConfirmRestore(true);
    } catch (err) {
      setError(err.message || 'Invalid backup JSON');
    }
  };

  const handleConfirmRestore = async () => {
    setShowConfirmRestore(false);
    setError(null);
    setStatus(null);
    try {
      const nextState = await restoreLedgerBackupJson(restoreInput);
      triggerLightHaptic();
      onRestored(nextState);
      setRestoreInput('');
      setRestoreMpin('');
      setPickedName(null);
      setShowPaste(false);
      setCanUndo(await hasRestoreSnapshot());
      setStatus('Backup restored successfully.');
    } catch (err) {
      setError(err.message || 'Invalid backup JSON');
    }
  };

  const handleUndoRestore = async () => {
    setError(null);
    setStatus(null);
    try {
      const restoredPrev = await undoLastRestore();
      if (restoredPrev) {
        triggerLightHaptic();
        onRestored(restoredPrev);
        setCanUndo(false);
        setStatus('Reverted to pre-restore ledger.');
      }
    } catch (err) {
      setError(err.message || 'Could not undo restore');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <ModalHeader title="Backup & Restore" onBack={onClose} />

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Card>
            <Text style={[type.heading, { color: colors.text }]}>Export Ledger Backup</Text>
            <Text style={[type.caption, { color: colors.textMuted, marginTop: 4, marginBottom: space.md }]}>
              Save a full offline JSON copy of your accounts, categories, transactions, and rules.
            </Text>
            <Pressable style={styles.primaryBtn} onPress={handleGenerateAndShare}>
              <Share2 size={16} color={colors.onPrimary} />
              <Text style={styles.primaryBtnText}>Export & Share Backup</Text>
            </Pressable>
          </Card>

          <Card>
            <Text style={[type.heading, { color: colors.text }]}>Restore From Backup</Text>
            <Text style={[type.caption, { color: colors.textMuted, marginTop: 4, marginBottom: space.md }]}>
              Choose a TapLedger .json backup file. Your current ledger will be verified before replacing.
            </Text>

            <Pressable style={styles.pickBtn} onPress={handlePickJson}>
              <FileUp size={16} color={colors.primary} />
              <Text style={styles.pickBtnText}>
                {pickedName ? `Selected: ${pickedName}` : 'Choose .JSON File'}
              </Text>
            </Pressable>

            {previewSummary ? (
              <View style={[styles.previewBox, { backgroundColor: colors.primarySoft }]}>
                <Text style={[type.caption, { color: colors.primary, fontFamily: font.bold }]}>
                  Valid backup: {previewSummary.accountsCount} account(s) ·{' '}
                  {previewSummary.transactionsCount} transaction(s) ·{' '}
                  {previewSummary.categoriesCount} categories
                </Text>
              </View>
            ) : null}

            <Pressable onPress={() => setShowPaste(v => !v)} style={{ marginBottom: space.sm }}>
              <Text style={[type.caption, { color: colors.textMuted, textDecorationLine: 'underline' }]}>
                {showPaste ? 'Hide manual JSON paste' : 'Or paste backup JSON manually'}
              </Text>
            </Pressable>

            {showPaste ? (
              <TextInput
                style={styles.jsonBox}
                multiline
                value={restoreInput}
                onChangeText={t => {
                  setRestoreInput(t);
                  setError(null);
                }}
                placeholder="Paste backup JSON here..."
                placeholderTextColor={colors.textMuted}
                textAlignVertical="top"
              />
            ) : null}

            {expectedMpin && restoreInput.trim() ? (
              <TextInput
                style={styles.mpinInput}
                value={restoreMpin}
                onChangeText={t => {
                  setRestoreMpin(t.replace(/\D/g, '').slice(0, 4));
                  setError(null);
                }}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
                placeholder="Enter 4-digit MPIN to authorize restore"
                placeholderTextColor={colors.textMuted}
              />
            ) : null}

            <Pressable
              style={[
                styles.outlinedBtn,
                (!restoreInput.trim() || isCheckingMpin) && styles.disabledBtn,
              ]}
              disabled={!restoreInput.trim() || isCheckingMpin}
              onPress={handleRequestRestore}>
              <Text style={styles.outlinedBtnText}>
                {isCheckingMpin ? 'Checking MPIN...' : 'Restore Backup'}
              </Text>
            </Pressable>

            {canUndo ? (
              <Pressable
                style={[styles.outlinedBtn, { marginTop: space.sm, borderColor: colors.warning }]}
                onPress={handleUndoRestore}>
                <Text style={[styles.outlinedBtnText, { color: colors.warning }]}>
                  Undo Last Restore (discards post-restore edits)
                </Text>
              </Pressable>
            ) : null}
          </Card>

          <ConfirmModal
            visible={showConfirmRestore}
            title="Replace current ledger?"
            message={
              previewSummary
                ? `This will replace your current data with ${previewSummary.accountsCount} account(s) and ${previewSummary.transactionsCount} transaction(s) from the backup.`
                : 'This will replace your current ledger with the selected backup.'
            }
            confirmLabel="Restore"
            destructive
            colors={colors}
            onCancel={() => {
              setShowConfirmRestore(false);
              setRestoreMpin('');
            }}
            onConfirm={handleConfirmRestore}
          />

          {status ? (
            <Text style={[type.caption, { color: colors.income, fontFamily: font.bold, textAlign: 'center' }]}>
              {status}
            </Text>
          ) : null}
          {error ? (
            <Text style={[type.caption, { color: colors.expense, fontFamily: font.bold, textAlign: 'center' }]}>
              {error}
            </Text>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = (colors, radius, space, font) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.bg },
    content: { padding: space.lg, gap: space.lg, paddingBottom: 40 },
    jsonBox: {
      minHeight: 100,
      maxHeight: 160,
      backgroundColor: colors.surfaceAlt,
      borderRadius: radius.md,
      padding: 12,
      color: colors.text,
      fontSize: 12,
      fontFamily: 'monospace',
      marginBottom: space.md,
    },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primary,
      borderRadius: radius.md,
      paddingVertical: 13,
    },
    primaryBtnText: { color: colors.onPrimary, fontSize: 14, fontFamily: font.bold },
    pickBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primarySoft,
      borderRadius: radius.md,
      paddingVertical: 12,
      marginBottom: space.md,
    },
    pickBtnText: { color: colors.primary, fontSize: 14, fontFamily: font.bold },
    previewBox: {
      borderRadius: radius.md,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: space.md,
    },
    mpinInput: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: radius.md,
      paddingHorizontal: 14,
      paddingVertical: 11,
      color: colors.text,
      fontSize: 15,
      fontFamily: font.semibold,
      marginBottom: space.md,
    },
    outlinedBtn: {
      borderWidth: 1,
      borderColor: colors.primary,
      borderRadius: radius.md,
      paddingVertical: 12,
      alignItems: 'center',
    },
    outlinedBtnText: { color: colors.primary, fontSize: 14, fontFamily: font.bold },
    disabledBtn: { opacity: 0.5 },
  });
