import React from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Text from '../ui/AppText';
import { Radius, Spacing } from '../theme/colors';
import { EmptyIllustration } from '../ui/Illustrations';
import { useTheme } from '../ui/theme';
import { ArrowLeft } from 'lucide-react-native';

export function ModalHeader({ title, onBack, rightLabel, onRightPress }) {
  const { colors, space, font } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: space.lg,
        paddingVertical: space.md,
        backgroundColor: colors.surface,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
      }}>
      <Pressable onPress={onBack} style={{ width: 44, height: 40, justifyContent: 'center' }} hitSlop={8}>
        <ArrowLeft size={22} color={colors.text} />
      </Pressable>
      <Text style={{ color: colors.text, fontSize: 16, fontFamily: font.bold }}>{title}</Text>
      <View style={{ minWidth: 44, alignItems: 'flex-end' }}>
        {rightLabel && onRightPress ? (
          <Pressable onPress={onRightPress} hitSlop={8}>
            <Text style={{ color: colors.primary, fontSize: 14, fontFamily: font.bold }}>
              {rightLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Color-blind-safe semantic pill pairing directional glyph + label + color.
 * type: 'INCOME' | 'EXPENSE' | 'TRANSFER' | 'ON_TRACK' | 'WARNING' | 'OVER'
 */
export function SemanticBadge({ type, label, colors }) {
  const config = {
    INCOME: { glyph: '↙', text: label || 'Credit', fg: colors.income, bg: colors.incomeContainer },
    EXPENSE: { glyph: '↗', text: label || 'Debit', fg: colors.expense, bg: colors.expenseContainer },
    TRANSFER: { glyph: '⇄', text: label || 'Transfer', fg: colors.transfer, bg: colors.transferContainer },
    ON_TRACK: { glyph: '✓', text: label || 'On Track', fg: colors.income, bg: colors.incomeContainer },
    WARNING: { glyph: '▲', text: label || 'Near Limit', fg: colors.warning, bg: colors.warningContainer },
    OVER: { glyph: '!', text: label || 'Over', fg: colors.expense, bg: colors.expenseContainer },
  }[type] || { glyph: '•', text: label || '', fg: colors.textMuted, bg: colors.surfaceContainer };

  return (
    <View style={[styles.badge, { backgroundColor: config.bg }]}>
      <Text style={[styles.badgeText, { color: config.fg }]}>
        {config.glyph} {config.text}
      </Text>
    </View>
  );
}

export function ProgressTrack({ percent = 0, color, trackColor }) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <View style={[styles.track, { backgroundColor: trackColor }]}>
      <View style={[styles.fill, { width: `${clamped}%`, backgroundColor: color }]} />
    </View>
  );
}

export function SectionHeader({ title, actionLabel, onAction, colors }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={[styles.sectionAction, { color: colors.primary }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({ illustration, title, subtitle, actionLabel, onAction, colors }) {
  return (
    <View style={styles.emptyWrap}>
      {illustration || <EmptyIllustration size={84} />}
      <Text style={[styles.emptyTitle, { color: colors.text }]}>{title}</Text>
      {subtitle ? (
        <Text style={[styles.emptySub, { color: colors.textMuted }]}>{subtitle}</Text>
      ) : null}
      {actionLabel && onAction ? (
        <Pressable
          style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
          onPress={onAction}>
          <Text style={[styles.emptyBtnText, { color: colors.onPrimary }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ConfirmModal({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  colors,
  onConfirm,
  onCancel,
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.confirmBackdrop}>
        <View
          style={[
            styles.confirmCard,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}>
          <Text style={[styles.confirmTitle, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.confirmMsg, { color: colors.textMuted }]}>{message}</Text>
          <View style={styles.confirmActions}>
            <Pressable
              style={[styles.confirmBtn, { backgroundColor: colors.surfaceContainer }]}
              onPress={onCancel}>
              <Text style={[styles.confirmBtnText, { color: colors.text }]}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[
                styles.confirmBtn,
                { backgroundColor: destructive ? colors.expense : colors.primary },
              ]}
              onPress={onConfirm}>
              <Text style={[styles.confirmBtnText, { color: '#FFFFFF' }]}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function ToastBanner({ message, colors }) {
  if (!message) return null;
  return (
    <View style={[styles.toast, { backgroundColor: colors.text }]}>
      <Text style={[styles.toastText, { color: colors.surface }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
  track: { height: 7, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 7, borderRadius: 4 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  sectionAction: { fontSize: 13, fontWeight: '700' },
  emptyWrap: {
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyIconText: { fontSize: 20, fontWeight: '800' },
  emptyTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyBtn: {
    marginTop: Spacing.xs,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: Radius.pill,
  },
  emptyBtnText: { fontSize: 13, fontWeight: '700' },
  confirmBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  confirmTitle: { fontSize: 17, fontWeight: '800' },
  confirmMsg: { fontSize: 14, lineHeight: 20 },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  confirmBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radius.md,
  },
  confirmBtnText: { fontSize: 14, fontWeight: '700' },
  toast: {
    position: 'absolute',
    bottom: 84,
    left: Spacing.md,
    right: Spacing.md,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    alignItems: 'center',
    zIndex: 50,
  },
  toastText: { fontSize: 13, fontWeight: '700' },
});
