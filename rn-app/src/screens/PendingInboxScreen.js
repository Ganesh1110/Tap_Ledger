import React, { useMemo } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useColorScheme,
  View,
} from 'react-native';
import Text from '../ui/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState, ModalHeader } from '../components';
import { BudgetBucket } from '../data/referenceCategories';
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import { InboxEmptyIllustration } from '../ui/Illustrations';
import { triggerLightHaptic } from '../utils/haptics';
import { formatPaiseToRupees } from '../utils/moneyFormatter';

export default function PendingInboxScreen({
  visible,
  transactions = [],
  accounts = [],
  categories = [],
  isPrivacy,
  onClose,
  onCategorizeBucket,
  onIgnoreTransaction,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const pendingTxs = useMemo(
    () => transactions.filter(tx => tx.status === 'PENDING'),
    [transactions],
  );
  const activeCategories = useMemo(
    () => categories.filter(c => c.isActive !== false),
    [categories],
  );
  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map(a => [a.id, a.name])),
    [accounts],
  );

  const handleBucketTap = (tx, bucket) => {
    const cat = activeCategories.find(c => c.bucket === bucket);
    if (!cat) return;
    triggerLightHaptic();
    onCategorizeBucket({
      txId: tx.id,
      categoryId: cat.id,
      rememberKeyword: tx.merchant || '',
    });
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <ModalHeader title={`Pending Inbox (${pendingTxs.length})`} onBack={onClose} />

        <ScrollView contentContainerStyle={styles.content}>
          {pendingTxs.length === 0 ? (
            <EmptyState
              illustration={<InboxEmptyIllustration size={84} />}
              title="All Caught Up"
              subtitle="No pending transactions awaiting review."
              actionLabel="Back to Ledger"
              onAction={onClose}
              colors={colors}
            />
          ) : (
            pendingTxs.map(tx => {
              const dateStr = new Date(
                tx.occurredAt || tx.createdAt,
              ).toLocaleDateString();
              return (
                <View key={tx.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex1}>
                      <Text style={styles.merchant}>
                        {tx.merchant || 'Unclassified'}
                      </Text>
                      <Text style={styles.sub}>
                        {accountMap[tx.accountId] || 'Account'} · {dateStr}
                      </Text>
                    </View>
                    <Text style={[styles.amount, { color: colors.expense }]}>
                      {isPrivacy
                        ? '₹ ••••'
                        : formatPaiseToRupees(tx.amountPaise)}
                    </Text>
                  </View>

                  <View style={styles.actionRow}>
                    <Pressable
                      style={[styles.bucketBtn, { borderColor: colors.primary }]}
                      onPress={() => handleBucketTap(tx, BudgetBucket.NEEDS)}>
                      <Text style={[styles.bucketText, { color: colors.primary }]}>
                        Needs
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[styles.bucketBtn, { borderColor: colors.warning }]}
                      onPress={() => handleBucketTap(tx, BudgetBucket.WANTS)}>
                      <Text style={[styles.bucketText, { color: colors.warning }]}>
                        Wants
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[styles.bucketBtn, { borderColor: colors.income }]}
                      onPress={() => handleBucketTap(tx, BudgetBucket.SAVINGS)}>
                      <Text style={[styles.bucketText, { color: colors.income }]}>
                        Savings
                      </Text>
                    </Pressable>
                    <Pressable
                      style={styles.ignoreBtn}
                      onPress={() => onIgnoreTransaction(tx.id)}>
                      <Text style={styles.ignoreText}>Ignore</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    flex1: { flex: 1, paddingRight: 8 },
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
    content: { padding: Spacing.md, gap: Spacing.sm, paddingBottom: 36 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      gap: Spacing.sm,
    },
    rowBetween: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    merchant: { color: colors.text, fontSize: 15, fontWeight: '700' },
    sub: { color: colors.textMuted, fontSize: 12 },
    amount: { fontSize: 15, fontWeight: '800' },
    actionRow: { flexDirection: 'row', gap: Spacing.xs, flexWrap: 'wrap' },
    bucketBtn: {
      flex: 1,
      minWidth: 68,
      borderWidth: 1,
      borderRadius: 10,
      paddingVertical: 8,
      alignItems: 'center',
    },
    bucketText: { fontSize: 12, fontWeight: '700' },
    ignoreBtn: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.surfaceContainer,
      alignItems: 'center',
    },
    ignoreText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
    emptyBox: { paddingVertical: 64, alignItems: 'center', gap: 6 },
    emptyTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
    emptySub: { color: colors.textMuted, fontSize: 13 },
  });
