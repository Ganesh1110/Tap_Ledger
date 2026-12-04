import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import Card from './Card';
import { useTheme } from './theme';

export function BuddyAvatar({ mood = 'happy', size = 48 }) {
  const cheekColor = '#FCA5A5';
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Circle cx={32} cy={32} r={30} fill="#EFE6D5" />
      {/* Ears */}
      <Path d="M14 26 L18 11 L29 20 Z" fill="#A69F95" />
      <Path d="M50 26 L46 11 L35 20 Z" fill="#A69F95" />
      <Path d="M17 24 L20 15 L26 20 Z" fill="#FBCFE8" />
      <Path d="M47 24 L44 15 L38 20 Z" fill="#FBCFE8" />
      {/* Head */}
      <Ellipse cx={32} cy={35} rx={20} ry={17} fill="#D6D1C9" />
      <Ellipse cx={32} cy={40} rx={13} ry={10} fill="#FAF7F0" />
      {/* Forehead stripes */}
      <Path d="M32 18 V24 M27 19 L28 24 M37 19 L36 24" stroke="#78716C" strokeWidth={2} strokeLinecap="round" />
      {/* Eyes */}
      {mood === 'cautious' ? (
        <>
          <Path d="M21 31 L27 33" stroke="#1F1B16" strokeWidth={2.4} strokeLinecap="round" />
          <Path d="M43 31 L37 33" stroke="#1F1B16" strokeWidth={2.4} strokeLinecap="round" />
          <Circle cx={24} cy={35} r={2.4} fill="#1F1B16" />
          <Circle cx={40} cy={35} r={2.4} fill="#1F1B16" />
        </>
      ) : (
        <>
          <Circle cx={24} cy={33} r={2.8} fill="#1F1B16" />
          <Circle cx={40} cy={33} r={2.8} fill="#1F1B16" />
          <Circle cx={25} cy={32} r={1} fill="#FFFFFF" />
          <Circle cx={41} cy={32} r={1} fill="#FFFFFF" />
        </>
      )}
      {/* Cheeks */}
      <Ellipse cx={18} cy={39} rx={3.5} ry={2} fill={cheekColor} opacity={0.65} />
      <Ellipse cx={46} cy={39} rx={3.5} ry={2} fill={cheekColor} opacity={0.65} />
      {/* Nose & Mouth */}
      <Path d="M30 37 H34 L32 39.5 Z" fill="#FB7185" />
      {mood === 'happy' ? (
        <Path d="M27 42 Q32 46 37 42" stroke="#1F1B16" strokeWidth={2} fill="none" strokeLinecap="round" />
      ) : mood === 'cautious' ? (
        <Path d="M28 43 Q32 40 36 43" stroke="#1F1B16" strokeWidth={2} fill="none" strokeLinecap="round" />
      ) : (
        <Path d="M28 42.5 Q32 44 36 42.5" stroke="#1F1B16" strokeWidth={1.8} fill="none" strokeLinecap="round" />
      )}
    </Svg>
  );
}

export default function BuddyMoodCard({
  incomePaise = 0,
  expensePaise = 0,
  dailySafePaise = 0,
  onPress,
}) {
  const { colors, type, font } = useTheme();

  let mood = 'calm';
  let tag = "BUDDY'S MOOD · STEADY";
  let headline = 'On track!';
  let body = 'Steady pace this month. Every rupee logged keeps things clear.';

  if (incomePaise > 0 && expensePaise > incomePaise) {
    mood = 'cautious';
    tag = "BUDDY'S MOOD · SPENDING";
    headline = 'Watch the pace.';
    body = 'Spending is ahead of income this month. One step at a time.';
  } else if (incomePaise > 0 && expensePaise <= incomePaise * 0.6) {
    mood = 'happy';
    tag = "BUDDY'S MOOD · SAVING";
    const pctSaved = Math.round(((incomePaise - expensePaise) / incomePaise) * 100);
    headline = 'So happy!';
    body = `You've kept ${pctSaved}% of this month's income so far. Nice discipline.`;
  } else if (dailySafePaise <= 0 && expensePaise > 0) {
    mood = 'cautious';
    tag = "BUDDY'S MOOD · BUDGET";
    headline = 'Tight week.';
    body = 'Daily budget is stretched. Pause optional wants until next cycle.';
  }

  return (
    <Card onPress={onPress} style={styles.card}>
      <View style={styles.row}>
        <BuddyAvatar mood={mood} size={52} />
        <View style={styles.textCol}>
          <Text style={[type.label, { color: colors.expense }]}>{tag}</Text>
          <Text style={[type.heading, { color: colors.text, fontFamily: font.bold }]}>
            {headline}
          </Text>
          <Text style={[type.caption, { color: colors.textMuted, lineHeight: 17 }]}>
            {body}
          </Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  textCol: { flex: 1, gap: 2 },
});
