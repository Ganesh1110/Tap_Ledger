import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { useTheme } from './theme';

const PALETTE = [
  '#C94A2D',
  '#7C3AED',
  '#EC4899',
  '#2563EB',
  '#14B8A6',
  '#D97706',
  '#2D6A4F',
];

export default function DonutChart({
  slices = [],
  size = 112,
  strokeWidth = 22,
  emptyLabel = 'No data',
}) {
  const { colors, type, font } = useTheme();
  const total = slices.reduce((s, item) => s + Math.max(0, item.value || 0), 0);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  let cumulative = 0;
  const renderedSlices =
    total > 0
      ? slices
          .filter(s => (s.value || 0) > 0)
          .map((item, idx) => {
            const fraction = item.value / total;
            const dashLength = fraction * circumference;
            const dashOffset = circumference - cumulative * circumference;
            cumulative += fraction;
            return {
              ...item,
              color: item.color || PALETTE[idx % PALETTE.length],
              pct: Math.round(fraction * 1000) / 10,
              dashArray: `${dashLength} ${circumference}`,
              dashOffset,
            };
          })
      : [];

  return (
    <View style={styles.row}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size}>
          <G rotation="-90" origin={`${center}, ${center}`}>
            <Circle
              cx={center}
              cy={center}
              r={radius}
              stroke={colors.surfaceAlt}
              strokeWidth={strokeWidth}
              fill="none"
            />
            {renderedSlices.map((s, idx) => (
              <Circle
                key={s.key || s.label || idx}
                cx={center}
                cy={center}
                r={radius}
                stroke={s.color}
                strokeWidth={strokeWidth}
                strokeDasharray={s.dashArray}
                strokeDashoffset={s.dashOffset}
                fill="none"
              />
            ))}
          </G>
        </Svg>
        {total === 0 ? (
          <Text style={[type.caption, { position: 'absolute', color: colors.textMuted }]}>
            {emptyLabel}
          </Text>
        ) : null}
      </View>

      <View style={styles.legend}>
        {renderedSlices.slice(0, 5).map((s, idx) => (
          <View key={s.key || s.label || idx} style={styles.legendRow}>
            <View style={styles.legendLeft}>
              <View style={[styles.dot, { backgroundColor: s.color }]} />
              <Text style={[type.caption, { color: colors.text }]} numberOfLines={1}>
                {s.label}
              </Text>
            </View>
            <Text style={[type.caption, { color: colors.textMuted, fontFamily: font.semibold }]}>
              {s.pct.toFixed(1)}%
            </Text>
          </View>
        ))}
        {renderedSlices.length === 0 ? (
          <Text style={[type.caption, { color: colors.textMuted }]}>
            Add entries to see the breakdown.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  legend: { flex: 1, gap: 8 },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  legendLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  dot: { width: 9, height: 9, borderRadius: 99 },
});
