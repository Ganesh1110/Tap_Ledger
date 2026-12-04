import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  useColorScheme,
  View,
} from 'react-native';
import Text from '../ui/AppText';
import { ConfirmModal } from '../components';
import { DarkColors, LightColors, Radius, Spacing } from '../theme/colors';
import { TAB_BAR_SPACE } from '../ui/theme';

export default function MoreScreen({
  ledgerState,
  hasMpin,
  onTogglePlayfulMode,
  onOpenAccounts,
  onOpenLoansAndFds,
  onOpenPendingInbox,
  onOpenStatementImport,
  onOpenMerchantRules,
  onOpenAiAssistant,
  onOpenMpinSettings,
  onOpenBackupRestore,
  onOpenDiagnostics,
  onResetOnboarding,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const pendingCount = (ledgerState.transactions || []).filter(t => t.status === 'PENDING').length;
  const accountsCount = (ledgerState.accounts || []).filter(a => a.isActive !== false).length;
  const loansCount = (ledgerState.loans || []).length + (ledgerState.fixedDeposits || []).length;
  const rulesCount = (ledgerState.merchantRules || []).length;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <Text style={styles.title}>More & Vault</Text>

      <Text style={styles.groupLabel}>ACCOUNTS & WEALTH</Text>
      <View style={styles.card}>
        <MenuRow
          title="Accounts & Cards"
          subtitle={`${accountsCount} active account(s)`}
          onPress={onOpenAccounts}
          colors={colors}
        />
        <View style={styles.divider} />
        <MenuRow
          title="Loans & Fixed Deposits"
          subtitle={`${loansCount} item(s) tracked`}
          onPress={onOpenLoansAndFds}
          colors={colors}
        />
      </View>

      <Text style={styles.groupLabel}>CAPTURE, IMPORT & AI</Text>
      <View style={styles.card}>
        <MenuRow
          title="Pending Inbox"
          subtitle={
            pendingCount > 0
              ? `${pendingCount} item(s) awaiting triage`
              : 'All caught up'
          }
          highlight={pendingCount > 0 ? colors.warning : null}
          onPress={onOpenPendingInbox}
          colors={colors}
        />
        <View style={styles.divider} />
        <MenuRow
          title="Statement Importer (CSV)"
          subtitle="Import bank CSV rows into your ledger"
          onPress={onOpenStatementImport}
          colors={colors}
        />
        <View style={styles.divider} />
        <MenuRow
          title="Smart Merchant Rules"
          subtitle={`${rulesCount} learned keyword rule(s)`}
          onPress={onOpenMerchantRules}
          colors={colors}
        />
        <View style={styles.divider} />
        <MenuRow
          title="AI Financial Assistant"
          subtitle="Offline Q&A from your ledger"
          onPress={onOpenAiAssistant}
          colors={colors}
        />
      </View>

      <Text style={styles.groupLabel}>EXPERIENCE & SECURITY</Text>
      <View style={styles.card}>
        <View style={styles.switchRow}>
          <View style={styles.flex1}>
            <Text style={styles.rowTitle}>Pace Pulse Coach</Text>
            <Text style={styles.rowSub}>
              Show pace emblem & savings coach card on Home
            </Text>
          </View>
          <Switch
            value={Boolean(ledgerState.playfulMode)}
            onValueChange={onTogglePlayfulMode}
          />
        </View>
        <View style={styles.divider} />
        <MenuRow
          title="App Lock (MPIN)"
          subtitle={hasMpin ? 'Enabled · 4-digit passcode active' : 'Off · tap to enable'}
          onPress={onOpenMpinSettings}
          colors={colors}
        />
        <View style={styles.divider} />
        <MenuRow
          title="Backup & Restore (JSON)"
          subtitle="Export or restore full offline ledger"
          onPress={onOpenBackupRestore}
          colors={colors}
        />
        <View style={styles.divider} />
        <MenuRow
          title="Ledger Health"
          subtitle="Account attribution & balance checks"
          onPress={onOpenDiagnostics}
          colors={colors}
        />
      </View>

      <Pressable
        style={styles.resetBtn}
        onPress={() => setShowResetConfirm(true)}>
        <Text style={[styles.resetText, { color: colors.expense }]}>
          Reset & Replay Onboarding
        </Text>
      </Pressable>

      <ConfirmModal
        visible={showResetConfirm}
        title="Reset Local Ledger?"
        message="This clears all accounts, transactions, rules, and MPIN from this device and restarts onboarding."
        confirmLabel="Reset All Data"
        destructive
        colors={colors}
        onCancel={() => setShowResetConfirm(false)}
        onConfirm={() => {
          setShowResetConfirm(false);
          onResetOnboarding();
        }}
      />
    </ScrollView>
  );
}

function MenuRow({ title, subtitle, highlight, onPress, colors }) {
  return (
    <Pressable style={rowStyles.row} onPress={onPress}>
      <View style={rowStyles.left}>
        <Text style={[rowStyles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[rowStyles.sub, { color: highlight || colors.textMuted }]}>
          {subtitle}
        </Text>
      </View>
      <Text style={[rowStyles.chevron, { color: colors.textMuted }]}>›</Text>
    </Pressable>
  );
}

const rowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  left: { flex: 1, paddingRight: 8, gap: 2 },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12 },
  chevron: { fontSize: 20, fontWeight: '600' },
});

const createStyles = colors =>
  StyleSheet.create({
    flex1: { flex: 1, paddingRight: 10 },
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing.md, paddingBottom: TAB_BAR_SPACE, gap: Spacing.sm },
    title: { color: colors.text, fontSize: 22, fontWeight: '800', marginBottom: 4 },
    groupLabel: {
      color: colors.textMuted,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.8,
      marginTop: Spacing.xs,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: Radius.lg,
      paddingHorizontal: Spacing.md,
      paddingVertical: 4,
      borderWidth: 1,
      borderColor: colors.outline,
    },
    divider: { height: 1, backgroundColor: colors.outline },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 10,
    },
    rowTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
    rowSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    resetBtn: {
      marginTop: Spacing.sm,
      borderWidth: 1,
      borderColor: colors.expense,
      borderRadius: Radius.md,
      paddingVertical: 13,
      alignItems: 'center',
    },
    resetText: { fontSize: 14, fontWeight: '700' },
  });
