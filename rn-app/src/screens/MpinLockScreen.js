import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import Text from '../ui/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ModalHeader } from '../components';
import {
  getMpinLockoutState,
  saveMpinLockoutState,
  verifyMpinWithLockout,
} from '../storage/ledgerStorage';
import { DarkColors, LightColors, Spacing } from '../theme/colors';

const MAX_ATTEMPTS = 5;

export function MpinGate({ expectedPin, onUnlock }) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [pin, setPin] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [lockoutLevel, setLockoutLevel] = useState(0);
  const [lockedUntilMs, setLockedUntilMs] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState(null);

  const isLockedOut = lockedUntilMs > nowMs;
  const secondsLeft = isLockedOut
    ? Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 1000))
    : 0;

  useEffect(() => {
    let mounted = true;
    getMpinLockoutState().then(state => {
      if (!mounted) return;
      const now = Date.now();
      setLockoutLevel(state.lockoutLevel || 0);
      if (state.lockedUntilMs > now) {
        setAttempts(state.attempts);
        setLockedUntilMs(state.lockedUntilMs);
        setNowMs(now);
      } else if (state.attempts > 0 && state.attempts < MAX_ATTEMPTS) {
        setAttempts(state.attempts);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isLockedOut) return undefined;
    const timer = setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (t >= lockedUntilMs) {
        setLockedUntilMs(0);
        setAttempts(0);
        setError(null);
        saveMpinLockoutState({ attempts: 0, lockoutLevel, lockedUntilMs: 0 });
      }
    }, 500);
    return () => clearInterval(timer);
  }, [isLockedOut, lockedUntilMs, lockoutLevel]);

  const handleDigit = async d => {
    if (isLockedOut || isChecking || pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    setError(null);
    if (next.length === 4) {
      setIsChecking(true);
      try {
        const check = await verifyMpinWithLockout(next, expectedPin);
        if (check.busy) {
          setPin('');
          return;
        }
        if (check.ok) {
          setAttempts(0);
          setLockoutLevel(0);
          setError(null);
          onUnlock();
        } else {
          setPin('');
          if (check.lockedOut) {
            const now = Date.now();
            setNowMs(now);
            setLockoutLevel(check.lockoutLevel || lockoutLevel + 1);
            setLockedUntilMs(now + check.secondsLeft * 1000);
          } else {
            setAttempts(MAX_ATTEMPTS - (check.attemptsLeft || 0));
          }
          setError(check.errorMessage);
        }
      } finally {
        setIsChecking(false);
      }
    }
  };

  return (
    <SafeAreaView style={styles.gateSafe}>
      <View style={styles.gateBox}>
        <Text style={styles.gateTitle}>TapLedger Locked</Text>
        <Text style={styles.gateSub}>Enter your 4-digit MPIN to continue</Text>

        <View style={styles.dotsRow}>
          {[0, 1, 2, 3].map(idx => (
            <View
              key={idx}
              style={[
                styles.dot,
                idx < pin.length && { backgroundColor: colors.primary, borderColor: colors.primary },
              ]}
            />
          ))}
        </View>

        {isLockedOut ? (
          <Text style={styles.errorText}>
            Too many attempts. Try again in {secondsLeft}s.
          </Text>
        ) : error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : null}

        <View style={styles.keypad}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((key, idx) => (
            <Pressable
              key={idx}
              style={[styles.keyBtn, (isLockedOut || isChecking) && { opacity: 0.45 }]}
              disabled={!key || isLockedOut || isChecking}
              onPress={() => {
                if (key === '⌫') {
                  setPin(p => p.slice(0, -1));
                } else if (key) {
                  handleDigit(key);
                }
              }}>
              <Text style={styles.keyText}>{key}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

export function MpinSettingsModal({
  visible,
  hasMpin,
  onClose,
  onSetMpin,
  onClearMpin,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState(null);

  const handleSave = async () => {
    if (!/^\d{4}$/.test(newPin)) {
      setError('MPIN must be exactly 4 digits');
      return;
    }
    if (newPin !== confirmPin) {
      setError('MPINs do not match');
      return;
    }
    try {
      await onSetMpin(newPin);
      setNewPin('');
      setConfirmPin('');
      setError(null);
      onClose();
    } catch (err) {
      setError(err?.message || 'Failed to save MPIN');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <ModalHeader title="App Lock (MPIN)" onBack={onClose} />

        <View style={styles.body}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {hasMpin ? 'Change 4-Digit MPIN' : 'Enable 4-Digit MPIN'}
            </Text>
            <Text style={styles.label}>New 4-Digit MPIN</Text>
            <TextInput
              style={styles.input}
              value={newPin}
              onChangeText={t => {
                setNewPin(t.replace(/\D/g, '').slice(0, 4));
                setError(null);
              }}
              keyboardType="number-pad"
              secureTextEntry
              placeholder="••••"
              placeholderTextColor={colors.textMuted}
            />
            <Text style={styles.label}>Confirm MPIN</Text>
            <TextInput
              style={styles.input}
              value={confirmPin}
              onChangeText={t => {
                setConfirmPin(t.replace(/\D/g, '').slice(0, 4));
                setError(null);
              }}
              keyboardType="number-pad"
              secureTextEntry
              placeholder="••••"
              placeholderTextColor={colors.textMuted}
            />
            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <Pressable style={styles.primaryBtn} onPress={handleSave}>
              <Text style={styles.primaryBtnText}>
                {hasMpin ? 'Update MPIN' : 'Enable MPIN Lock'}
              </Text>
            </Pressable>

            {hasMpin && (
              <Pressable
                style={styles.dangerBtn}
                onPress={async () => {
                  await onClearMpin();
                  onClose();
                }}>
                <Text style={styles.dangerBtnText}>Disable MPIN Lock</Text>
              </Pressable>
            )}
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    gateSafe: {
      flex: 1,
      backgroundColor: colors.background,
      justifyContent: 'center',
      alignItems: 'center',
      padding: Spacing.lg,
    },
    gateBox: { width: '100%', maxWidth: 320, alignItems: 'center', gap: Spacing.md },
    gateTitle: { color: colors.text, fontSize: 24, fontWeight: '800' },
    gateSub: { color: colors.textMuted, fontSize: 14 },
    dotsRow: { flexDirection: 'row', gap: 16, marginVertical: Spacing.sm },
    dot: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 2,
      borderColor: colors.outline,
    },
    keypad: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 14,
      marginTop: Spacing.sm,
    },
    keyBtn: {
      width: 76,
      height: 60,
      borderRadius: 16,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
      alignItems: 'center',
      justifyContent: 'center',
    },
    keyText: { color: colors.text, fontSize: 22, fontWeight: '700' },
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
    body: { padding: Spacing.md },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: Spacing.md,
      borderWidth: 1,
      borderColor: colors.outline,
      gap: Spacing.sm,
    },
    cardTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    label: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
    input: {
      backgroundColor: colors.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.outline,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 18,
      letterSpacing: 8,
    },
    primaryBtn: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 13,
      alignItems: 'center',
      marginTop: 4,
    },
    primaryBtnText: { color: colors.onPrimary, fontSize: 14, fontWeight: '700' },
    dangerBtn: {
      borderWidth: 1,
      borderColor: colors.expense,
      borderRadius: 12,
      paddingVertical: 12,
      alignItems: 'center',
    },
    dangerBtnText: { color: colors.expense, fontSize: 14, fontWeight: '700' },
    errorText: { color: colors.expense, fontSize: 13, fontWeight: '700' },
  });
