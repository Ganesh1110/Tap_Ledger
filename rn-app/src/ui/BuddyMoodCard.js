import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import Card from './Card';
import { useTheme } from './theme';

export function PaceEmblem({ mood = 'calm', size = 44 }) {
  const { colors } = useTheme();
  const accent =
    mood === 'happy'
      ? colors.income
      : mood === 'cautious'
      ? colors.expense
      : colors.warning;
  const bg =
    mood === 'happy'
      ? colors.incomeSoft
      : mood === 'cautious'
      ? colors.expenseSoft
      : colors.warningSoft;

  return (
    <View
      style={[
        styles.emblemWrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          borderColor: `${accent}40`,
        },
      ]}>
      <Svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24">
        <Circle
          cx={12}
          cy={12}
          r={9}
          stroke={accent}
          strokeWidth={1.8}
          fill="none"
          opacity={0.35}
        />
        <Path
          d="M4 13 H8.2 L10.3 7.5 L13.7 16.5 L15.8 11.5 L20 11.5"
          stroke={accent}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}

export const BuddyAvatar = PaceEmblem;

export function getPaceMood({ incomePaise = 0, expensePaise = 0, dailySafePaise = 0 }) {
  if (incomePaise > 0 && expensePaise > incomePaise) return 'cautious';
  if (incomePaise > 0 && expensePaise <= incomePaise * 0.65) return 'happy';
  if (dailySafePaise <= 0 && expensePaise > 0) return 'cautious';
  return 'calm';
}

export default function BuddyMoodCard({
  incomePaise = 0,
  expensePaise = 0,
  dailySafePaise = 0,
  onPress,
}) {
  const { colors, type, font } = useTheme();
  const mood = getPaceMood({ incomePaise, expensePaise, dailySafePaise });

  let tag = 'PACE · STEADY';
  let headline = 'On track';
  let body = 'Steady pace this month. Every rupee logged keeps your plan clear.';
  let tagColor = colors.warning;

  if (mood === 'cautious') {
    tag = 'PACE · WATCH';
    headline = 'Tighter margin';
    body =
      incomePaise > 0 && expensePaise > incomePaise
        ? 'Spending is ahead of income this month. Pause non-essential wants.'
        : 'Daily budget is stretched. Trim optional spends until next cycle.';
    tagColor = colors.expense;
  } else if (mood === 'happy') {
    tag = 'PACE · SAVING';
    const pctSaved = Math.round(((incomePaise - expensePaise) / incomePaise) * 100);
    headline = 'Strong cushion';
    body = `${pctSaved}% of monthly income retained this month.`;
    tagColor = colors.income;
  }

  return (
    <Card onPress={onPress} style={styles.card}>
      <View style={styles.row}>
        <PaceEmblem mood={mood} size={46} />
        <View style={styles.textCol}>
          <Text style={[type.label, { color: tagColor }]}>{tag}</Text>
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
  emblemWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  card: { paddingVertical: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  textCol: { flex: 1, gap: 2 },
});
