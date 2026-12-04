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
import { EmptyState, ModalHeader } from '../components';
import { AdvancePolicy, BudgetBucket } from '../data/referenceCategories';
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import {
  CATEGORY_ICON_OPTIONS,
  CategoryIcon,
  resolveCategoryIconKey,
} from '../ui/CategoryIcon';

const BUCKETS = [BudgetBucket.NEEDS, BudgetBucket.WANTS, BudgetBucket.SAVINGS];
const POLICIES = [
  { key: AdvancePolicy.CARRY_TO_ADVANCE, label: 'Carries over' },
  { key: AdvancePolicy.SWEEP_TO_SAVINGS, label: 'Move to Savings' },
  { key: AdvancePolicy.EXPIRE, label: 'Reset monthly' },
];

export default function CategoryManagementScreen({
  visible,
  categories = [],
  onClose,
  onAddCategory,
  onUpdateCategory,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [showArchived, setShowArchived] = useState(false);
  const [editingCat, setEditingCat] = useState(null); // null = closed, { id: null } = new, { id: ... } = edit
  const [nameInput, setNameInput] = useState('');
  const [bucketInput, setBucketInput] = useState(BudgetBucket.NEEDS);
  const [policyInput, setPolicyInput] = useState(AdvancePolicy.CARRY_TO_ADVANCE);
  const [iconInput, setIconInput] = useState(null);
  const [error, setError] = useState(null);

  const visibleCategories = useMemo(
    () =>
      categories.filter(c =>
        showArchived ? c.isActive === false : c.isActive !== false,
      ),
    [categories, showArchived],
  );

  const openAddModal = () => {
    setEditingCat({ id: null });
    setNameInput('');
    setBucketInput(BudgetBucket.NEEDS);
    setPolicyInput(AdvancePolicy.CARRY_TO_ADVANCE);
    setIconInput(null);
    setError(null);
  };

  const openEditModal = cat => {
    setEditingCat(cat);
    setNameInput(cat.name);
    setBucketInput(cat.bucket || BudgetBucket.NEEDS);
    setPolicyInput(cat.advancePolicy || AdvancePolicy.CARRY_TO_ADVANCE);
    setIconInput(cat.icon || resolveCategoryIconKey(cat));
    setError(null);
  };

  const handleSave = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setError('Category name is required');
      return;
    }
    const duplicate = categories.some(
      c =>
        c.id !== editingCat?.id &&
        c.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      setError('A category with this name already exists');
      return;
    }

    const resolvedIcon =
      iconInput ||
      resolveCategoryIconKey({ name: trimmed, bucket: bucketInput });

    if (editingCat?.id == null) {
      await onAddCategory({
        name: trimmed,
        bucket: bucketInput,
        icon: resolvedIcon,
        advancePolicy: policyInput,
      });
    } else {
      await onUpdateCategory(editingCat.id, {
        name: trimmed,
        bucket: bucketInput,
        icon: resolvedIcon,
        advancePolicy: policyInput,
      });
    }
    setEditingCat(null);
  };

  const bucketColor = bucket => {
    if (bucket === BudgetBucket.SAVINGS) return colors.income;
    if (bucket === BudgetBucket.WANTS) return colors.warning;
    return colors.primary;
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <ModalHeader
          title="Categories"
          onBack={onClose}
          rightLabel="+ Add"
          onRightPress={openAddModal}
        />

        <View style={styles.tabRow}>
          <Pressable
            style={[styles.tabPill, !showArchived && styles.tabPillActive]}
            onPress={() => setShowArchived(false)}>
            <Text
              style={[
                styles.tabPillText,
                !showArchived && styles.tabPillTextActive,
              ]}>
              Active ({categories.filter(c => c.isActive !== false).length})
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tabPill, showArchived && styles.tabPillActive]}
            onPress={() => setShowArchived(true)}>
            <Text
              style={[
                styles.tabPillText,
                showArchived && styles.tabPillTextActive,
              ]}>
              Archived ({categories.filter(c => c.isActive === false).length})
            </Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {visibleCategories.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                {showArchived
                  ? 'No archived categories.'
                  : 'No active categories. Tap "+ Add" to create one.'}
              </Text>
            </View>
          ) : (
            visibleCategories.map(cat => {
              const policyLabel =
                POLICIES.find(p => p.key === cat.advancePolicy)?.label ||
                'Rollover Surplus';
              return (
                <View key={cat.id} style={styles.catCard}>
                  <Pressable
                    style={styles.catLeft}
                    onPress={() => openEditModal(cat)}>
                    <CategoryIcon category={cat} size={38} />
                    <View style={styles.catInfo}>
                      <View style={styles.catTitleRow}>
                        <Text style={styles.catName}>{cat.name}</Text>
                        <View
                          style={[
                            styles.bucketBadge,
                            { borderColor: bucketColor(cat.bucket) },
                          ]}>
                          <Text
                            style={[
                              styles.bucketBadgeText,
                              { color: bucketColor(cat.bucket) },
                            ]}>
                            {cat.bucket}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.catSub}>
                        {policyLabel} · Tap to edit
                      </Text>
                    </View>
                  </Pressable>

                  <Pressable
                    style={styles.archiveBtn}
                    onPress={() =>
                      onUpdateCategory(cat.id, {
                        isActive: cat.isActive === false,
                      })
                    }>
                    <Text
                      style={[
                        styles.archiveBtnText,
                        {
                          color:
                            cat.isActive === false
                              ? colors.income
                              : colors.expense,
                        },
                      ]}>
                      {cat.isActive === false ? 'Restore' : 'Archive'}
                    </Text>
                  </Pressable>
                </View>
              );
            })
          )}
        </ScrollView>

        {/* Add / Edit Category Modal */}
        <Modal
          visible={editingCat !== null}
          animationType="slide"
          onRequestClose={() => setEditingCat(null)}>
          <SafeAreaView style={styles.safeArea}>
            <View style={styles.topBar}>
              <Pressable onPress={() => setEditingCat(null)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Text style={styles.title}>
                {editingCat?.id == null ? 'New Category' : 'Edit Category'}
              </Text>
              <Pressable onPress={handleSave}>
                <Text style={styles.addText}>Save</Text>
              </Pressable>
            </View>

            <View style={styles.formBody}>
              <Text style={styles.label}>Category Name</Text>
              <TextInput
                style={styles.input}
                value={nameInput}
                onChangeText={t => {
                  setNameInput(t);
                  setError(null);
                }}
                placeholder="e.g. Health & Fitness"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={styles.label}>Icon</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.iconStrip}
                contentContainerStyle={styles.iconStripContent}>
                {CATEGORY_ICON_OPTIONS.map(opt => {
                  const effectiveKey =
                    iconInput ||
                    resolveCategoryIconKey({ name: nameInput, bucket: bucketInput });
                  const active = effectiveKey === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      style={[styles.iconOption, active && styles.iconOptionActive]}
                      onPress={() => setIconInput(opt.key)}>
                      <CategoryIcon
                        iconKey={opt.key}
                        category={{ bucket: bucketInput }}
                        size={36}
                      />
                      <Text
                        style={[
                          styles.iconOptionLabel,
                          active && styles.iconOptionLabelActive,
                        ]}
                        numberOfLines={1}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={styles.label}>50 / 30 / 20 Bucket</Text>
              <View style={styles.chipRow}>
                {BUCKETS.map(b => {
                  const active = bucketInput === b;
                  return (
                    <Pressable
                      key={b}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setBucketInput(b)}>
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}>
                        {b}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>Month-End Surplus Rule</Text>
              <View style={styles.chipRow}>
                {POLICIES.map(p => {
                  const active = policyInput === p.key;
                  return (
                    <Pressable
                      key={p.key}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setPolicyInput(p.key)}>
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}>
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {error ? <Text style={styles.error}>{error}</Text> : null}
            </View>
          </SafeAreaView>
        </Modal>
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
    cancelText: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
    title: { color: colors.text, fontSize: 17, fontWeight: '800' },
    addText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
    tabRow: {
      flexDirection: 'row',
      gap: Spacing.xs,
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.sm,
    },
    tabPill: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
    },
    tabPillActive: {
      backgroundColor: colors.primaryContainer,
      borderColor: colors.primary,
    },
    tabPillText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
    tabPillTextActive: { color: colors.onPrimaryContainer },
    content: { padding: Spacing.md, gap: Spacing.xs, paddingBottom: 36 },
    catCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    catLeft: {
      flex: 1,
      paddingRight: 8,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    catInfo: { flex: 1, gap: 4 },
    iconStrip: { flexGrow: 0 },
    iconStripContent: { gap: 8, paddingVertical: 4 },
    iconOption: {
      alignItems: 'center',
      paddingHorizontal: 8,
      paddingVertical: 8,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.outline,
      backgroundColor: colors.surface,
      width: 68,
      gap: 4,
    },
    iconOptionActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primaryContainer,
    },
    iconOptionLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '600' },
    iconOptionLabelActive: { color: colors.onPrimaryContainer, fontWeight: '700' },
    catTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    catName: { color: colors.text, fontSize: 15, fontWeight: '700' },
    bucketBadge: {
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    bucketBadgeText: { fontSize: 10, fontWeight: '800' },
    catSub: { color: colors.textMuted, fontSize: 12 },
    archiveBtn: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.surfaceContainer,
    },
    archiveBtnText: { fontSize: 12, fontWeight: '700' },
    emptyBox: { paddingVertical: 48, alignItems: 'center' },
    emptyText: { color: colors.textMuted, fontSize: 14 },
    formBody: { padding: Spacing.md, gap: Spacing.sm },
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
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
    },
    chipActive: {
      backgroundColor: colors.primaryContainer,
      borderColor: colors.primary,
    },
    chipText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
    chipTextActive: { color: colors.onPrimaryContainer },
    error: { color: colors.expense, fontSize: 13, fontWeight: '600', marginTop: 6 },
  });
