import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { PrivacyIllustration, WelcomeIllustration } from '../ui/Illustrations';
import ProgressRing from '../ui/ProgressRing';
import {
  BudgetBucket,
  DEFAULT_CATEGORIES,
  distributeIncome503020,
} from '../data/referenceCategories';
import { saveOnboardingSetup } from '../storage/ledgerStorage';
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import { formatPaiseToRupees, parseRupeesToPaise } from '../utils/moneyFormatter';

const STEPS = [
  'Welcome',
  'Step 1 of 5: Income',
  'Step 2 of 5: Accounts',
  'Step 3 of 5: Monthly Plan',
  'Step 4 of 5: Privacy',
  'Step 5 of 5: Review',
];

export default function OnboardingScreen({ onOnboardingComplete }) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [step, setStep] = useState(0);
  const [incomeInput, setIncomeInput] = useState('');
  const [incomePaise, setIncomePaise] = useState(0);
  const [incomeError, setIncomeError] = useState(null);

  const [bankAccounts, setBankAccounts] = useState([
    { id: 'bank-1', name: 'Main Bank', identifierLast4: '', balanceInput: '0', isSavings: false },
  ]);
  const [cashInput, setCashInput] = useState('0');
  const [creditCards, setCreditCards] = useState([]);
  const [accountsError, setAccountsError] = useState(null);

  const [allocations, setAllocations] = useState(() => distributeIncome503020(0));
  const [isCommitting, setIsCommitting] = useState(false);
  const [commitError, setCommitError] = useState(null);

  const handleIncomeChange = text => {
    setIncomeInput(text);
    setIncomeError(null);
    try {
      const paise = parseRupeesToPaise(text, false);
      setIncomePaise(paise);
    } catch {
      setIncomePaise(0);
    }
  };

  const applyIncomePreset = rupees => {
    const str = String(rupees);
    setIncomeInput(str);
    setIncomePaise(rupees * 100);
    setIncomeError(null);
  };

  const handleNext = () => {
    if (step === 1) {
      try {
        const paise = parseRupeesToPaise(incomeInput, false);
        setIncomePaise(paise);
        setIncomeError(null);
        // Auto-seed 50/30/20 if allocations are all zero
        const currentTotal = Object.values(allocations).reduce((a, b) => a + b, 0);
        if (currentTotal === 0) {
          setAllocations(distributeIncome503020(paise));
        }
        setStep(2);
      } catch (err) {
        setIncomeError(err.message || 'Enter a valid monthly income');
      }
      return;
    }

    if (step === 2) {
      if (bankAccounts.length === 0) {
        setAccountsError('Add at least one bank account.');
        return;
      }
      for (const acc of bankAccounts) {
        if (!acc.name.trim()) {
          setAccountsError('Every bank account needs a name.');
          return;
        }
        try {
          parseRupeesToPaise(acc.balanceInput || '0', true);
        } catch (err) {
          setAccountsError(`${acc.name}: ${err.message}`);
          return;
        }
      }
      try {
        parseRupeesToPaise(cashInput || '0', true);
      } catch (err) {
        setAccountsError(`Cash: ${err.message}`);
        return;
      }
      for (const card of creditCards) {
        if (!card.name.trim()) {
          setAccountsError('Every credit card needs a name.');
          return;
        }
        try {
          parseRupeesToPaise(card.outstandingInput || '0', true);
        } catch (err) {
          setAccountsError(`${card.name}: ${err.message}`);
          return;
        }
      }
      setAccountsError(null);
      setStep(3);
      return;
    }

    setStep(prev => Math.min(STEPS.length - 1, prev + 1));
  };

  const handleBack = () => {
    setStep(prev => Math.max(0, prev - 1));
  };

  const addBankAccount = () => {
    setBankAccounts(prev => [
      ...prev,
      {
        id: `bank-${Date.now()}`,
        name: `Bank ${prev.length + 1}`,
        identifierLast4: '',
        balanceInput: '0',
        isSavings: false,
      },
    ]);
  };

  const updateBankAccount = (id, patch) => {
    setBankAccounts(prev => prev.map(b => (b.id === id ? { ...b, ...patch } : b)));
    setAccountsError(null);
  };

  const removeBankAccount = id => {
    if (bankAccounts.length <= 1) return;
    setBankAccounts(prev => prev.filter(b => b.id !== id));
  };

  const addCreditCard = () => {
    setCreditCards(prev => [
      ...prev,
      {
        id: `card-${Date.now()}`,
        name: `Card ${prev.length + 1}`,
        identifierLast4: '',
        outstandingInput: '0',
        creditLimitInput: '',
        dueDay: '',
      },
    ]);
  };

  const updateCreditCard = (id, patch) => {
    setCreditCards(prev => prev.map(c => (c.id === id ? { ...c, ...patch } : c)));
    setAccountsError(null);
  };

  const removeCreditCard = id => {
    setCreditCards(prev => prev.filter(c => c.id !== id));
  };

  const updateCategoryAllocation = (categoryId, rupeesText) => {
    try {
      const paise = parseRupeesToPaise(rupeesText || '0', true);
      setAllocations(prev => ({ ...prev, [categoryId]: paise }));
    } catch {
      // Ignore transient invalid typing
    }
  };

  const summary = useMemo(() => {
    let assetsPaise = 0;
    for (const b of bankAccounts) {
      try {
        assetsPaise += parseRupeesToPaise(b.balanceInput || '0', true);
      } catch {
        // ignore
      }
    }
    try {
      assetsPaise += parseRupeesToPaise(cashInput || '0', true);
    } catch {
      // ignore
    }

    let liabilitiesPaise = 0;
    for (const c of creditCards) {
      try {
        liabilitiesPaise += parseRupeesToPaise(c.outstandingInput || '0', true);
      } catch {
        // ignore
      }
    }

    const totalBudgetedPaise = Object.values(allocations).reduce((a, b) => a + b, 0);
    return {
      assetsPaise,
      liabilitiesPaise,
      netWorthPaise: assetsPaise - liabilitiesPaise,
      totalBudgetedPaise,
    };
  }, [bankAccounts, cashInput, creditCards, allocations]);

  const handleCommit = async () => {
    setIsCommitting(true);
    setCommitError(null);
    try {
      const parsedBanks = bankAccounts.map(b => ({
        name: b.name,
        identifierLast4: b.identifierLast4.trim(),
        balancePaise: parseRupeesToPaise(b.balanceInput || '0', true),
        isSavings: b.isSavings,
      }));
      const cashBalancePaise = parseRupeesToPaise(cashInput || '0', true);
      const parsedCards = creditCards.map(c => ({
        name: c.name,
        identifierLast4: c.identifierLast4.trim(),
        outstandingPaise: parseRupeesToPaise(c.outstandingInput || '0', true),
        creditLimitPaise: c.creditLimitInput
          ? parseRupeesToPaise(c.creditLimitInput, true)
          : null,
        dueDay: c.dueDay ? Number.parseInt(c.dueDay, 10) || null : null,
      }));

      const savedState = await saveOnboardingSetup({
        incomePaise,
        bankAccounts: parsedBanks,
        cashBalancePaise,
        creditCards: parsedCards,
        allocations,
      });
      onOnboardingComplete(savedState);
    } catch (err) {
      setCommitError(err.message || 'Failed to save setup');
    } finally {
      setIsCommitting(false);
    }
  };

  const primaryActionLabel =
    step === 0
      ? 'Get Started'
      : step === 1
      ? 'Continue to Accounts'
      : step === 2
      ? 'Continue to Envelopes'
      : step === 3
      ? 'Continue'
      : step === 4
      ? 'Review Setup'
      : 'Finish Setup';

  const handlePrimaryPress = () => {
    if (step === 0) {
      setStep(1);
    } else if (step === 5) {
      handleCommit();
    } else {
      handleNext();
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.topBar}>
        {step > 0 ? (
          <Pressable onPress={handleBack} style={styles.backButton} hitSlop={8}>
            <ArrowLeft size={22} color={colors.text} />
          </Pressable>
        ) : (
          <View style={styles.backButton} />
        )}
        <Text style={styles.topBarTitle}>{STEPS[step]}</Text>
        <View style={styles.topBarRight}>
          {step > 0 && <Text style={styles.stepCounter}>{step}/5</Text>}
        </View>
      </View>

      {step > 0 && (
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${(step / 5) * 100}%` }]} />
        </View>
      )}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {step === 0 && (
            <View style={styles.welcomeWrap}>
              <View style={styles.welcomeHero}>
                <View style={styles.illustrationCenter}>
                  <WelcomeIllustration size={116} />
                </View>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>100% OFFLINE · PRIVATE</Text>
                </View>
                <Text style={styles.heroTitle}>TapLedger</Text>
                <Text style={styles.heroSubtitle}>
                  Zero-cloud personal finance. Track balances, 50/30/20 budgets, cash-flow
                  forecasts, and month-close rollovers on your device.
                </Text>
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>What we will set up</Text>
                <View style={styles.checklistItem}>
                  <Text style={styles.checklistNum}>1</Text>
                  <Text style={styles.bullet}>Monthly income & 50/30/20 envelopes</Text>
                </View>
                <View style={styles.checklistDivider} />
                <View style={styles.checklistItem}>
                  <Text style={styles.checklistNum}>2</Text>
                  <Text style={styles.bullet}>Bank accounts, cash & credit cards</Text>
                </View>
                <View style={styles.checklistDivider} />
                <View style={styles.checklistItem}>
                  <Text style={styles.checklistNum}>3</Text>
                  <Text style={styles.bullet}>On-device privacy & ledger defaults</Text>
                </View>
              </View>
            </View>
          )}

          {step === 1 && (
            <View style={styles.stepWrap}>
              <Text style={styles.stepHeading}>Monthly Take-Home Income</Text>
              <Text style={styles.stepSub}>
                Used to seed your Needs (50%), Wants (30%), and Savings (20%) budgets.
              </Text>

              <View style={styles.card}>
                <Text style={styles.label}>Monthly Income (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={incomeInput}
                  onChangeText={handleIncomeChange}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 75000"
                  placeholderTextColor={colors.textMuted}
                />
                {incomeError ? <Text style={styles.errorText}>{incomeError}</Text> : null}

                <View style={styles.chipRow}>
                  {[30000, 50000, 100000].map(preset => (
                    <Pressable
                      key={preset}
                      style={styles.chip}
                      onPress={() => applyIncomePreset(preset)}>
                      <Text style={styles.chipText}>
                        {formatPaiseToRupees(preset * 100).replace('.00', '')}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {incomePaise > 0 && (
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>50 / 30 / 20 Plan Preview</Text>
                  <View style={styles.ringPreviewRow}>
                    {[
                      { label: 'Needs', pct: 0.5, paise: Math.floor(incomePaise * 0.5), color: colors.needs },
                      { label: 'Wants', pct: 0.3, paise: Math.floor(incomePaise * 0.3), color: colors.wants },
                      { label: 'Savings', pct: 0.2, paise: incomePaise - Math.floor(incomePaise * 0.5) - Math.floor(incomePaise * 0.3), color: colors.savings },
                    ].map(item => (
                      <View key={item.label} style={styles.ringPreviewCol}>
                        <ProgressRing
                          progress={item.pct}
                          size={76}
                          stroke={8}
                          color={item.color}
                          track={colors.surfaceContainer}>
                          <Text style={styles.ringPctText}>{Math.round(item.pct * 100)}%</Text>
                        </ProgressRing>
                        <Text style={styles.ringLabelText}>{item.label}</Text>
                        <Text style={styles.ringAmtText}>
                          {formatPaiseToRupees(item.paise).replace('.00', '')}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </View>
          )}

          {step === 2 && (
            <View style={styles.stepWrap}>
              <Text style={styles.stepHeading}>Accounts & Opening Balances</Text>
              <Text style={styles.stepSub}>
                Add your bank accounts, cash on hand, and credit cards.
              </Text>

              {bankAccounts.map((acc, index) => (
                <View key={acc.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>Bank Account {index + 1}</Text>
                    {bankAccounts.length > 1 && (
                      <Pressable onPress={() => removeBankAccount(acc.id)}>
                        <Text style={styles.deleteText}>Remove</Text>
                      </Pressable>
                    )}
                  </View>
                  <Text style={styles.label}>Account Name</Text>
                  <TextInput
                    style={styles.input}
                    value={acc.name}
                    onChangeText={t => updateBankAccount(acc.id, { name: t })}
                    placeholder="e.g. HDFC Savings"
                    placeholderTextColor={colors.textMuted}
                  />
                  <View style={styles.twoCol}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Last 4 Digits</Text>
                      <TextInput
                        style={styles.input}
                        value={acc.identifierLast4}
                        onChangeText={t =>
                          updateBankAccount(acc.id, { identifierLast4: t.replace(/\D/g, '').slice(0, 4) })
                        }
                        keyboardType="number-pad"
                        placeholder="1234"
                        placeholderTextColor={colors.textMuted}
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Balance (₹)</Text>
                      <TextInput
                        style={styles.input}
                        value={acc.balanceInput}
                        onChangeText={t => updateBankAccount(acc.id, { balanceInput: t })}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={colors.textMuted}
                      />
                    </View>
                  </View>
                  <View style={styles.rowBetween}>
                    <Text style={styles.label}>Dedicated Savings Account</Text>
                    <Switch
                      value={acc.isSavings}
                      onValueChange={v => updateBankAccount(acc.id, { isSavings: v })}
                    />
                  </View>
                </View>
              ))}

              <Pressable style={styles.outlinedBtn} onPress={addBankAccount}>
                <Text style={styles.outlinedBtnText}>+ Add Another Bank Account</Text>
              </Pressable>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Cash on Hand</Text>
                <TextInput
                  style={styles.input}
                  value={cashInput}
                  onChangeText={t => {
                    setCashInput(t);
                    setAccountsError(null);
                  }}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              {creditCards.map((card, index) => (
                <View key={card.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>Credit Card {index + 1}</Text>
                    <Pressable onPress={() => removeCreditCard(card.id)}>
                      <Text style={styles.deleteText}>Remove</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.label}>Card Name</Text>
                  <TextInput
                    style={styles.input}
                    value={card.name}
                    onChangeText={t => updateCreditCard(card.id, { name: t })}
                    placeholder="e.g. HDFC Millennia"
                    placeholderTextColor={colors.textMuted}
                  />
                  <View style={styles.twoCol}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Outstanding (₹)</Text>
                      <TextInput
                        style={styles.input}
                        value={card.outstandingInput}
                        onChangeText={t => updateCreditCard(card.id, { outstandingInput: t })}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={colors.textMuted}
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Due Day (1–31)</Text>
                      <TextInput
                        style={styles.input}
                        value={card.dueDay}
                        onChangeText={t =>
                          updateCreditCard(card.id, { dueDay: t.replace(/\D/g, '').slice(0, 2) })
                        }
                        keyboardType="number-pad"
                        placeholder="15"
                        placeholderTextColor={colors.textMuted}
                      />
                    </View>
                  </View>
                </View>
              ))}

              <Pressable style={styles.outlinedBtn} onPress={addCreditCard}>
                <Text style={styles.outlinedBtnText}>+ Add Credit Card</Text>
              </Pressable>

              {accountsError ? <Text style={styles.errorText}>{accountsError}</Text> : null}
            </View>
          )}

          {step === 3 && (
            <View style={styles.stepWrap}>
              <View style={styles.rowBetween}>
                <Text style={styles.stepHeading}>Budget Envelopes</Text>
                <Pressable onPress={() => setAllocations(distributeIncome503020(incomePaise))}>
                  <Text style={styles.linkText}>Auto 50/30/20</Text>
                </Pressable>
              </View>
              <Text style={styles.stepSub}>
                Allocated {formatPaiseToRupees(summary.totalBudgetedPaise)} of{' '}
                {formatPaiseToRupees(incomePaise)}
              </Text>

              {[BudgetBucket.NEEDS, BudgetBucket.WANTS, BudgetBucket.SAVINGS].map(bucket => {
                const bucketCats = DEFAULT_CATEGORIES.filter(c => c.bucket === bucket);
                const bucketTotalPaise = bucketCats.reduce(
                  (sum, cat) => sum + (allocations[cat.id] || 0),
                  0,
                );
                return (
                  <View key={bucket} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{bucket}</Text>
                      <Text style={styles.bucketSubtotal}>
                        {formatPaiseToRupees(bucketTotalPaise)}
                      </Text>
                    </View>
                    {bucketCats.map(cat => {
                      const rupees = Math.floor((allocations[cat.id] || 0) / 100);
                      return (
                        <View key={cat.id} style={styles.envelopeRow}>
                          <Text style={styles.envelopeName}>{cat.name}</Text>
                          <TextInput
                            style={styles.envelopeInput}
                            defaultValue={String(rupees)}
                            key={`${cat.id}-${rupees}`}
                            onEndEditing={e => updateCategoryAllocation(cat.id, e.nativeEvent.text)}
                            keyboardType="number-pad"
                          />
                        </View>
                      );
                    })}
                  </View>
                );
              })}
            </View>
          )}

          {step === 4 && (
            <View style={styles.stepWrap}>
              <View style={styles.illustrationCenter}>
                <PrivacyIllustration size={100} />
              </View>
              <Text style={styles.stepHeading}>Offline Privacy & Platform</Text>
              <Text style={styles.stepSub}>
                Your financial ledger never leaves this device. No cloud sync, no telemetry.
              </Text>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  {Platform.OS === 'ios' ? 'iOS Capture Mode' : 'Android Capture Mode'}
                </Text>
                <Text style={styles.bullet}>
                  {Platform.OS === 'ios'
                    ? '• Log transactions fast via Manual Entry, CSV/PDF Statement Import, or Apple Shortcuts.'
                    : '• Log transactions via Manual Entry, CSV/PDF Statement Import, or optional notification capture.'}
                </Text>
                <Text style={styles.bullet}>• Encrypted local backups anytime from Settings.</Text>
              </View>
            </View>
          )}

          {step === 5 && (
            <View style={styles.stepWrap}>
              <Text style={styles.stepHeading}>Review & Launch</Text>
              <View style={styles.card}>
                <RowStat label="Monthly Income" value={formatPaiseToRupees(incomePaise)} colors={colors} />
                <RowStat label="Total Assets" value={formatPaiseToRupees(summary.assetsPaise)} colors={colors} />
                <RowStat label="Card Liabilities" value={formatPaiseToRupees(summary.liabilitiesPaise)} colors={colors} />
                <RowStat
                  label="Starting Net Worth"
                  value={formatPaiseToRupees(summary.netWorthPaise)}
                  colors={colors}
                  bold
                />
                <RowStat
                  label="Total Budgeted"
                  value={formatPaiseToRupees(summary.totalBudgetedPaise)}
                  colors={colors}
                />
              </View>

              {commitError ? <Text style={styles.errorText}>{commitError}</Text> : null}
            </View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            style={[styles.primaryBtn, isCommitting && styles.disabledBtn]}
            disabled={isCommitting}
            onPress={handlePrimaryPress}>
            {isCommitting ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={styles.primaryBtnText}>{primaryActionLabel}</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function RowStat({ label, value, colors, bold = false }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
      <Text style={{ color: colors.textMuted, fontSize: 14, fontWeight: bold ? '700' : '400' }}>
        {label}
      </Text>
      <Text style={{ color: colors.text, fontSize: 14, fontWeight: bold ? '700' : '600' }}>
        {value}
      </Text>
    </View>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    flex: { flex: 1 },
    safeArea: { flex: 1, backgroundColor: colors.background },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.outline,
    },
    backButton: { width: 64, minHeight: 44, justifyContent: 'center' },
    backText: { color: colors.primary, fontSize: 15, fontWeight: '600' },
    topBarTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    topBarRight: { width: 64, alignItems: 'flex-end', justifyContent: 'center' },
    stepCounter: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
    progressTrack: { height: 4, backgroundColor: colors.surfaceContainerHigh, width: '100%' },
    progressFill: { height: 4, backgroundColor: colors.primary },
    scrollContent: { padding: Spacing.md, paddingBottom: Spacing.xl },
    welcomeWrap: { gap: Spacing.lg, paddingTop: Spacing.sm },
    welcomeHero: { gap: Spacing.sm },
    illustrationCenter: { alignItems: 'center', marginBottom: 4 },
    badge: {
      alignSelf: 'flex-start',
      backgroundColor: colors.primaryContainer,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    badgeText: { color: colors.onPrimaryContainer, fontSize: 11, fontWeight: '700' },
    heroTitle: { color: colors.text, fontSize: 34, fontWeight: '800' },
    heroSubtitle: { color: colors.textMuted, fontSize: 15, lineHeight: 22 },
    checklistItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 6 },
    checklistNum: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.primaryContainer,
      color: colors.onPrimaryContainer,
      textAlign: 'center',
      lineHeight: 24,
      fontSize: 12,
      fontWeight: '800',
    },
    checklistDivider: { height: 1, backgroundColor: colors.outline },
    ringPreviewRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 6 },
    ringPreviewCol: { alignItems: 'center', flex: 1, gap: 4 },
    ringPctText: { color: colors.text, fontSize: 13, fontWeight: '800' },
    ringLabelText: { color: colors.text, fontSize: 12, fontWeight: '700', marginTop: 2 },
    ringAmtText: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
    bucketSubtotal: { color: colors.primary, fontSize: 13, fontWeight: '700' },
    footer: {
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.outline,
    },
    stepWrap: { gap: Spacing.md },
    stepHeading: { color: colors.text, fontSize: 22, fontWeight: '700' },
    stepSub: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      gap: Spacing.xs,
    },
    cardTitle: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 4 },
    bullet: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
    label: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
    input: {
      backgroundColor: colors.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.outline,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 15,
    },
    chipRow: { flexDirection: 'row', gap: Spacing.xs, marginTop: 4 },
    chip: {
      backgroundColor: colors.primaryContainer,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
    },
    chipText: { color: colors.onPrimaryContainer, fontSize: 13, fontWeight: '600' },
    twoCol: { flexDirection: 'row', gap: Spacing.sm },
    col: { flex: 1, gap: 4 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    deleteText: { color: colors.expense, fontSize: 13, fontWeight: '600' },
    linkText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
    envelopeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 4,
    },
    envelopeName: { color: colors.text, fontSize: 14, flex: 1, paddingRight: 8 },
    envelopeInput: {
      width: 110,
      backgroundColor: colors.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.outline,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      color: colors.text,
      textAlign: 'right',
      fontSize: 14,
      fontWeight: '600',
    },
    primaryBtn: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: Spacing.xs,
    },
    disabledBtn: { opacity: 0.6 },
    primaryBtnText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
    outlinedBtn: {
      borderWidth: 1,
      borderColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 12,
      alignItems: 'center',
    },
    outlinedBtnText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
    errorText: { color: colors.expense, fontSize: 13, fontWeight: '600' },
  });
