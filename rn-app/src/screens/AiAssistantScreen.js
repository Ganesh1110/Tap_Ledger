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
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Sparkles } from 'lucide-react-native';
import { useTheme } from '../ui/theme';
import { answerFinancialQuery, QUICK_PROMPTS } from '../utils/financialAssistant';

export default function AiAssistantScreen({
  visible,
  ledgerState,
  selectedYear,
  selectedMonth,
  onClose,
}) {
  const { colors, radius, space, font } = useTheme();
  const styles = useMemo(() => createStyles(colors, radius, space, font), [colors, radius, space, font]);

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hi! Ask me anything about your net worth, safe daily spend, cash-flow forecast, or budget plan. Everything stays private and offline.',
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
          <Pressable onPress={onClose} style={styles.backBtn} hitSlop={8}>
            <ArrowLeft size={22} color={colors.text} />
          </Pressable>
          <View style={styles.titleCenter}>
            <Text style={styles.title}>Financial Assistant</Text>
            <Text style={styles.subtitle}>Private & offline</Text>
          </View>
          <View style={styles.backBtn} />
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
                  {!isUser && (
                    <View style={styles.assistantTag}>
                      <Sparkles size={12} color={colors.primary} />
                      <Text style={styles.assistantTagText}>TapLedger</Text>
                    </View>
                  )}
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
            style={{ flexGrow: 0 }}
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

const createStyles = (colors, radius, space, font) =>
  StyleSheet.create({
    flex1: { flex: 1 },
    safeArea: { flex: 1, backgroundColor: colors.bg },
    topBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      backgroundColor: colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    backBtn: { width: 40, height: 40, justifyContent: 'center' },
    titleCenter: { alignItems: 'center' },
    title: { color: colors.text, fontSize: 16, fontFamily: font.bold },
    subtitle: { color: colors.income, fontSize: 11, fontFamily: font.semibold },
    chatContent: { padding: space.lg, gap: space.md },
    bubble: {
      maxWidth: '86%',
      borderRadius: radius.md,
      padding: space.md,
    },
    userBubble: {
      alignSelf: 'flex-end',
      backgroundColor: colors.primary,
    },
    assistantBubble: {
      alignSelf: 'flex-start',
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    assistantTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginBottom: 4,
    },
    assistantTagText: {
      color: colors.primary,
      fontSize: 11,
      fontFamily: font.bold,
    },
    bubbleText: { fontSize: 14, lineHeight: 20, fontFamily: font.medium },
    userText: { color: colors.onPrimary },
    assistantText: { color: colors.text },
    promptsRow: {
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    promptChip: {
      backgroundColor: colors.primarySoft,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.pill,
    },
    promptText: { color: colors.primary, fontSize: 12.5, fontFamily: font.semibold },
    inputRow: {
      flexDirection: 'row',
      gap: space.sm,
      padding: space.md,
      backgroundColor: colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      alignItems: 'center',
    },
    input: {
      flex: 1,
      backgroundColor: colors.surfaceAlt,
      borderRadius: radius.pill,
      paddingHorizontal: 16,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 14,
      fontFamily: font.medium,
    },
    sendBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderRadius: radius.pill,
    },
    sendText: { color: colors.onPrimary, fontSize: 14, fontFamily: font.bold },
  });
