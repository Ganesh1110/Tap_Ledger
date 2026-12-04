import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import Text from '../ui/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Trash2 } from 'lucide-react-native';
import { EmptyState, ModalHeader } from '../components';
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import { CategoryIcon, getBucketTint } from '../ui/CategoryIcon';
import { RulesEmptyIllustration } from '../ui/Illustrations';

export default function MerchantRulesScreen({
  visible,
  rules = [],
  categories = [],
  onClose,
  onAddRule,
  onDeleteRule,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const activeCategories = useMemo(
    () => categories.filter(c => c.isActive !== false),
    [categories],
  );
  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map(c => [c.id, c])),
    [categories],
  );

  const [showAdd, setShowAdd] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState(
    activeCategories[0]?.id || null,
  );
  const [error, setError] = useState(null);

  const effectiveCatId = selectedCategoryId || activeCategories[0]?.id || null;

  const handleSave = async () => {
    if (!keyword.trim()) {
      setError('Enter a merchant keyword (e.g. Swiggy, Uber)');
      return;
    }
    if (!effectiveCatId) {
      setError('Select a category');
      return;
    }
    await onAddRule({ keyword: keyword.trim(), categoryId: effectiveCatId });
    setKeyword('');
    setError(null);
    setShowAdd(false);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <ModalHeader
          title="Merchant Rules"
          onBack={onClose}
          rightLabel="+ Add"
          onRightPress={() => setShowAdd(true)}
        />

        <ScrollView contentContainerStyle={styles.content}>
          {rules.length === 0 ? (
            <EmptyState
              illustration={<RulesEmptyIllustration size={84} />}
              title="No rules yet"
              subtitle="Rules auto-categorize imported bank statements and are learned when you review Pending Inbox items."
              actionLabel="Add Rule"
              onAction={() => setShowAdd(true)}
              colors={colors}
            />
          ) : (
            rules.map(rule => {
              const cat = categoryMap[rule.categoryId];
              const tint = getBucketTint(cat?.bucket, colors);
              return (
                <View key={rule.id} style={styles.card}>
                  <View style={styles.ruleLeft}>
                    <CategoryIcon category={cat} size={36} iconSize={18} />
                    <View style={styles.flex1}>
                      <Text style={styles.keyword}>"{rule.keyword}"</Text>
                      <View style={[styles.catChipPill, { backgroundColor: `${tint}18`, borderColor: `${tint}35` }]}>
                        <Text style={[styles.catChipText, { color: tint }]}>
                          {cat ? `${cat.name} · ${cat.bucket}` : 'Category'}
                        </Text>
                      </View>
                    </View>
                  </View>
                  <Pressable
                    style={styles.deleteBtn}
                    hitSlop={6}
                    onPress={() => onDeleteRule(rule.id)}>
                    <Trash2 size={16} color={colors.expense} />
                  </Pressable>
                </View>
              );
            })
          )}
        </ScrollView>

        <Modal visible={showAdd} animationType="slide" onRequestClose={() => setShowAdd(false)}>
          <SafeAreaView style={styles.safeArea}>
            <View style={styles.topBar}>
              <Pressable onPress={() => setShowAdd(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Text style={styles.title}>New Merchant Rule</Text>
              <Pressable onPress={handleSave}>
                <Text style={styles.addText}>Save</Text>
              </Pressable>
            </View>
            <View style={styles.formBody}>
              <Text style={styles.label}>Keyword Match</Text>
              <TextInput
                style={styles.input}
                value={keyword}
                onChangeText={t => {
                  setKeyword(t);
                  setError(null);
                }}
                placeholder="e.g. Swiggy, Amazon, BESCOM"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={styles.label}>Assign Category</Text>
              <View style={styles.chipWrap}>
                {activeCategories.map(cat => {
                  const active = effectiveCatId === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      style={[styles.chip, styles.catSelectChip, active && styles.chipActive]}
                      onPress={() => setSelectedCategoryId(cat.id)}>
                      <CategoryIcon category={cat} size={22} iconSize={12} />
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {cat.name}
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
    flex1: { flex: 1, paddingRight: 8, gap: 2 },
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
    content: { padding: Spacing.md, gap: Spacing.xs, paddingBottom: 36 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    keyword: { color: colors.text, fontSize: 15, fontWeight: '700' },
    sub: { color: colors.textMuted, fontSize: 12 },
    ruleLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, paddingRight: 8 },
    catChipPill: {
      alignSelf: 'flex-start',
      marginTop: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      borderWidth: 1,
    },
    catChipText: { fontSize: 11, fontWeight: '700' },
    catSelectChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 6 },
    deleteBtn: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.surfaceContainer,
    },
    deleteText: { fontSize: 12, fontWeight: '700' },
    emptyBox: { paddingVertical: 64, alignItems: 'center', gap: 6 },
    emptyTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
    emptySub: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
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
