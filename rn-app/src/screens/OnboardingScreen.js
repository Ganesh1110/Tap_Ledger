import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import Text from '../ui/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Check,
  CreditCard,
  Landmark,
  PieChart,
  ShieldCheck,
  Wallet,
  Zap,
} from 'lucide-react-native';
import { CategoryIcon } from '../ui/CategoryIcon';
import { PrivacyIllustration, WelcomeIllustration } from '../ui/Illustrations';
import ProgressRing from '../ui/ProgressRing';
import {
  BudgetBucket,
  DEFAULT_CATEGORIES,
  distributeIncome503020,
} from '../data/referenceCategories';
import { saveOnboardingSetup } from '../storage/ledgerStorage';
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import { triggerLightHaptic } from '../utils/haptics';
import { formatPaiseToRupees, parseRupeesToPaise } from '../utils/moneyFormatter';

const STEPS = [
  'Welcome',
  'Your monthly income',
  'Where your money lives',
  'Your 50/30/20 plan',
  'Offline privacy',
  'Ready to launch',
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
  const [hasEditedAllocations, setHasEditedAllocations] = useState(false);
  const [expandedBankIds, setExpandedBankIds] = useState({});
  const [isCommitting, setIsCommitting] = useState(false);
  const [commitError, setCommitError] = useState(null);
  const finishScale = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    if (step === 5) {
      finishScale.setValue(0.6);
      Animated.spring(finishScale, {
        toValue: 1,
        friction: 5,
        tension: 90,
        useNativeDriver: true,
      }).start();
      triggerLightHaptic();
    }
  }, [step, finishScale]);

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
        // Auto-seed 50/30/20 if allocations are zero or user hasn't manually edited envelopes
        const currentTotal = Object.values(allocations).reduce((a, b) => a + b, 0);
        if (currentTotal === 0 || !hasEditedAllocations) {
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
      setHasEditedAllocations(true);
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
      triggerLightHaptic();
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
      ? 'Continue to Plan'
      : step === 3
      ? 'Continue'
      : step === 4
      ? 'Review Setup'
      : 'Open my dashboard';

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
      {step > 0 && (
        <>
          <View style={styles.topBar}>
            <Pressable onPress={handleBack} style={styles.backButton} hitSlop={8}>
              <ArrowLeft size={22} color={colors.text} />
            </Pressable>
            <Text style={styles.topBarTitle}>{STEPS[step]}</Text>
            <View style={styles.topBarRight}>
              <Text style={styles.stepCounter}>{step}/5</Text>
            </View>
          </View>
          <View style={styles.progressDotsRow}>
            {[1, 2, 3, 4, 5].map(idx => (
              <View
                key={idx}
                style={[
                  styles.progressSegment,
                  idx <= step && { backgroundColor: colors.primary },
                ]}
              />
            ))}
          </View>
        </>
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
                  <WelcomeIllustration size={168} />
                </View>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>100% OFFLINE</Text>
                </View>
                <Text style={styles.heroTitle}>Your money, calmly organised</Text>
                <Text style={styles.heroSubtitle}>
                  Track balances, plan your 50/30/20 split, and log expenses in seconds—all
                  privately on your device.
                </Text>
              </View>

              <View style={styles.card}>
                {[
                  {
                    Icon: ShieldCheck,
                    color: colors.income,
                    bg: colors.incomeContainer,
                    title: 'Private & 100% offline',
                    sub: 'Your ledger never leaves your phone.',
                  },
                  {
                    Icon: PieChart,
                    color: colors.primary,
                    bg: colors.primaryContainer,
                    title: 'Quick 50/30/20 plan',
                    sub: 'Balance Needs, Wants & Savings effortlessly.',
                  },
                  {
                    Icon: Zap,
                    color: colors.warning,
                    bg: colors.warningContainer,
                    title: 'Fast capture',
                    sub: '1-tap entry keypad & CSV statement import.',
                  },
                ].map((item, idx) => (
                  <React.Fragment key={item.title}>
                    {idx > 0 ? <View style={styles.checklistDivider} /> : null}
                    <View style={styles.benefitRow}>
                      <View style={[styles.benefitIcon, { backgroundColor: item.bg }]}>
                        <item.Icon size={18} color={item.color} />
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.benefitTitle}>{item.title}</Text>
                        <Text style={styles.benefitSub}>{item.sub}</Text>
                      </View>
                    </View>
                  </React.Fragment>
                ))}
              </View>
            </View>
          )}

          {step === 1 && (
            <View style={styles.stepWrap}>
              <Text style={styles.stepHeading}>Your monthly income</Text>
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
              <Text style={styles.stepHeading}>Where your money lives</Text>
              <Text style={styles.stepSub}>
                Add your bank accounts, cash on hand, and credit cards.
              </Text>

              {bankAccounts.map((acc, index) => {
                const isExpanded = Boolean(expandedBankIds[acc.id]);
                return (
                  <View key={acc.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <View style={styles.accHeaderLeft}>
                        <View style={[styles.accTypeBadge, { backgroundColor: colors.primaryContainer }]}>
                          <Landmark size={16} color={colors.primary} />
                        </View>
                        <Text style={styles.cardTitle}>
                          {acc.name.trim() || `Bank Account ${index + 1}`}
                        </Text>
                      </View>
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
                    <Text style={styles.label}>Current Balance (₹)</Text>
                    <TextInput
                      style={styles.input}
                      value={acc.balanceInput}
                      onChangeText={t => updateBankAccount(acc.id, { balanceInput: t })}
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                    />

                    <Pressable
                      style={styles.collapseToggle}
                      onPress={() =>
                        setExpandedBankIds(prev => ({ ...prev, [acc.id]: !prev[acc.id] }))
                      }>
                      <Text style={styles.linkText}>
                        {isExpanded ? 'Hide optional details' : 'Optional details (last 4 digits, savings) ›'}
                      </Text>
                    </Pressable>

                    {isExpanded ? (
                      <View style={styles.optionalGroup}>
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
                        <View style={styles.rowBetween}>
                          <Text style={styles.label}>Dedicated Savings Account</Text>
                          <Switch
                            value={acc.isSavings}
                            onValueChange={v => updateBankAccount(acc.id, { isSavings: v })}
                          />
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}

              <Pressable style={styles.outlinedBtn} onPress={addBankAccount}>
                <Text style={styles.outlinedBtnText}>+ Add Another Bank Account</Text>
              </Pressable>

              <View style={styles.card}>
                <View style={styles.accHeaderLeft}>
                  <View style={[styles.accTypeBadge, { backgroundColor: colors.incomeContainer }]}>
                    <Wallet size={16} color={colors.income} />
                  </View>
                  <Text style={styles.cardTitle}>Cash on Hand</Text>
                </View>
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
                    <View style={styles.accHeaderLeft}>
                      <View style={[styles.accTypeBadge, { backgroundColor: colors.expenseContainer }]}>
                        <CreditCard size={16} color={colors.expense} />
                      </View>
                      <Text style={styles.cardTitle}>
                        {card.name.trim() || `Credit Card ${index + 1}`}
                      </Text>
                    </View>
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
                <Pressable
                  onPress={() => {
                    setHasEditedAllocations(false);
                    setAllocations(distributeIncome503020(incomePaise));
                  }}>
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
                          <View style={styles.accHeaderLeft}>
                            <CategoryIcon category={cat} size={28} iconSize={14} />
                            <Text style={styles.envelopeName}>{cat.name}</Text>
                          </View>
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
                <Text style={styles.bullet}>• Export and restore offline JSON backups anytime from More.</Text>
              </View>
            </View>
          )}

          {step === 5 && (
            <View style={styles.stepWrap}>
              <View style={styles.finishHero}>
                <Animated.View
                  style={[
                    styles.finishBadge,
                    {
                      backgroundColor: colors.incomeContainer,
                      transform: [{ scale: finishScale }],
                    },
                  ]}>
                  <Check size={34} color={colors.income} strokeWidth={2.8} />
                </Animated.View>
                <Text style={styles.stepHeading}>You're all set!</Text>
                <Text style={styles.stepSub}>
                  Everything is ready on your device. Tap below to open your dashboard.
                </Text>
              </View>
              <View style={styles.card}>
                <RowStat label="Monthly Income" value={formatPaiseToRupees(incomePaise)} colors={colors} />
                {(summary.assetsPaise !== 0 || summary.liabilitiesPaise !== 0) ? (
                  <>
                    {summary.assetsPaise !== 0 ? (
                      <RowStat label="Total Assets" value={formatPaiseToRupees(summary.assetsPaise)} colors={colors} />
                    ) : null}
                    {summary.liabilitiesPaise !== 0 ? (
                      <RowStat label="Card Liabilities" value={formatPaiseToRupees(summary.liabilitiesPaise)} colors={colors} />
                    ) : null}
                    <RowStat
                      label="Starting Net Worth"
                      value={formatPaiseToRupees(summary.netWorthPaise)}
                      colors={colors}
                      bold
                    />
                  </>
                ) : (
                  <Text style={styles.stepSub}>
                    You can add account balances anytime from Accounts.
                  </Text>
                )}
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
    progressDotsRow: {
      flexDirection: 'row',
      gap: 6,
      paddingHorizontal: Spacing.md,
      paddingVertical: 10,
      backgroundColor: colors.surface,
    },
    progressSegment: {
      flex: 1,
      height: 5,
      borderRadius: 999,
      backgroundColor: colors.surfaceContainerHigh,
    },
    scrollContent: { padding: Spacing.md, paddingBottom: Spacing.xl },
    welcomeWrap: { gap: Spacing.lg, paddingTop: Spacing.lg },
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
    heroTitle: { color: colors.text, fontSize: 30, fontWeight: '800', lineHeight: 36 },
    heroSubtitle: { color: colors.textMuted, fontSize: 15, lineHeight: 22 },
    benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
    benefitIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    benefitTitle: { color: colors.text, fontSize: 14.5, fontWeight: '700' },
    benefitSub: { color: colors.textMuted, fontSize: 12.5, marginTop: 1 },
    accHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
    accTypeBadge: {
      width: 32,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    collapseToggle: { paddingTop: 4 },
    optionalGroup: { gap: Spacing.xs, paddingTop: 4 },
    finishHero: { alignItems: 'center', gap: 8, paddingVertical: Spacing.sm },
    finishBadge: {
      width: 68,
      height: 68,
      borderRadius: 34,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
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
