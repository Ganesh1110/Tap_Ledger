import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DarkColors, LightColors, Spacing } from '../theme/colors';
import { answerFinancialQuery, QUICK_PROMPTS } from '../utils/financialAssistant';

export default function AiAssistantScreen({
  visible,
  ledgerState,
  selectedYear,
  selectedMonth,
  onClose,
}) {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? DarkColors : LightColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hi! I am your offline TapLedger Financial Assistant. All answers are computed locally from your ledger with zero cloud calls.',
    },
  ]);

  const sendMessage = text => {
    const q = (text || input).trim();
    if (!q) return;
    const reply = answerFinancialQuery({
      query: q,
      ledgerState,
      selectedYear,
      selectedMonth,
    });
    setMessages(prev => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: q },
      { id: `a-${Date.now() + 1}`, role: 'assistant', text: reply },
    ]);
    if (!text) setInput('');
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <View style={styles.titleCenter}>
            <Text style={styles.title}>AI Financial Assistant</Text>
            <Text style={styles.subtitle}>On-Device Deterministic Engine</Text>
          </View>
          <View style={{ width: 56 }} />
        </View>

        <KeyboardAvoidingView
          style={styles.flex1}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            style={styles.flex1}
            contentContainerStyle={styles.chatContent}
            keyboardShouldPersistTaps="handled">
            {messages.map(msg => {
              const isUser = msg.role === 'user';
              return (
                <View
                  key={msg.id}
                  style={[
                    styles.bubble,
                    isUser ? styles.userBubble : styles.assistantBubble,
                  ]}>
                  <Text
                    style={[
                      styles.bubbleText,
                      isUser ? styles.userText : styles.assistantText,
                    ]}>
                    {msg.text}
                  </Text>
                </View>
              );
            })}
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.promptsRow}>
            {QUICK_PROMPTS.map(prompt => (
              <Pressable
                key={prompt}
                style={styles.promptChip}
                onPress={() => sendMessage(prompt)}>
                <Text style={styles.promptText}>{prompt}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder="Ask about net worth, forecast, spending..."
              placeholderTextColor={colors.textMuted}
              onSubmitEditing={() => sendMessage()}
            />
            <Pressable style={styles.sendBtn} onPress={() => sendMessage()}>
              <Text style={styles.sendText}>Ask</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    flex1: { flex: 1 },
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
    titleCenter: { alignItems: 'center' },
    title: { color: colors.text, fontSize: 16, fontWeight: '800' },
    subtitle: { color: colors.income, fontSize: 11, fontWeight: '700' },
    chatContent: { padding: Spacing.md, gap: Spacing.sm },
    bubble: {
      maxWidth: '86%',
      borderRadius: 16,
      padding: 12,
    },
    userBubble: {
      alignSelf: 'flex-end',
      backgroundColor: colors.primary,
    },
    assistantBubble: {
      alignSelf: 'flex-start',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.outline,
    },
    bubbleText: { fontSize: 14, lineHeight: 20 },
    userText: { color: colors.onPrimary, fontWeight: '600' },
    assistantText: { color: colors.text },
    promptsRow: {
      paddingHorizontal: Spacing.md,
      paddingVertical: 8,
      gap: 8,
    },
    promptChip: {
      backgroundColor: colors.primaryContainer,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
    },
    promptText: { color: colors.onPrimaryContainer, fontSize: 12, fontWeight: '700' },
    inputRow: {
      flexDirection: 'row',
      gap: Spacing.xs,
      padding: Spacing.sm,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.outline,
      alignItems: 'center',
    },
    input: {
      flex: 1,
      backgroundColor: colors.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.outline,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 14,
    },
    sendBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 999,
    },
    sendText: { color: colors.onPrimary, fontSize: 14, fontWeight: '700' },
  });
