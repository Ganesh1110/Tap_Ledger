import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { useTheme } from './theme';

export default function DivergingNetChart({ items = [], height = 170 }) {
  const { colors, type } = useTheme();
  const maxVal = Math.max(
    1,
    ...items.map(i => Math.max(i.incomePaise || 0, i.expensePaise || 0)),
  );

  const chartWidth = 300;
  const zeroY = height * 0.54;
  const topSpace = zeroY - 12;
  const bottomSpace = height - zeroY - 12;
  const slotWidth = items.length > 0 ? chartWidth / items.length : chartWidth;
  const barWidth = Math.min(28, Math.max(14, slotWidth * 0.56));

  const netPoints = items.map((item, idx) => {
    const x = idx * slotWidth + slotWidth / 2;
    const net = (item.incomePaise || 0) - (item.expensePaise || 0);
    const y =
      net >= 0
        ? zeroY - (net / maxVal) * topSpace
        : zeroY + (Math.abs(net) / maxVal) * bottomSpace;
    return { x, y };
  });

  const linePath = netPoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  return (
    <View style={styles.wrap}>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: colors.income }]} />
          <Text style={[type.caption, { color: colors.textMuted }]}>Income</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: colors.expense }]} />
          <Text style={[type.caption, { color: colors.textMuted }]}>Expense</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: colors.heroGold }]} />
          <Text style={[type.caption, { color: colors.textMuted }]}>Net</Text>
        </View>
      </View>

      <Svg width="100%" height={height} viewBox={`0 0 ${chartWidth} ${height}`}>
        <Line
          x1={0}
          y1={zeroY}
          x2={chartWidth}
          y2={zeroY}
          stroke={colors.border}
          strokeWidth={1.2}
        />
        {items.map((item, idx) => {
          const cx = idx * slotWidth + slotWidth / 2;
          const x = cx - barWidth / 2;
          const incH = ((item.incomePaise || 0) / maxVal) * topSpace;
          const expH = ((item.expensePaise || 0) / maxVal) * bottomSpace;
          return (
            <React.Fragment key={item.label || idx}>
              {incH > 0 ? (
                <Rect
                  x={x}
                  y={zeroY - incH}
                  width={barWidth}
                  height={Math.max(3, incH)}
                  rx={4}
                  fill={colors.income}
                />
              ) : null}
              {expH > 0 ? (
                <Rect
                  x={x}
                  y={zeroY + 2}
                  width={barWidth}
                  height={Math.max(3, expH)}
                  rx={4}
                  fill={colors.expense}
                />
              ) : null}
            </React.Fragment>
          );
        })}

        {netPoints.length > 1 ? (
          <Path
            d={linePath}
            stroke={colors.heroGold}
            strokeWidth={2.2}
            fill="none"
          />
        ) : null}
        {netPoints.map((pt, idx) => (
          <Circle
            key={`pt-${idx}`}
            cx={pt.x}
            cy={pt.y}
            r={3.2}
            fill={colors.heroGold}
          />
        ))}
      </Svg>

      <View style={styles.labelsRow}>
        {items.map((item, idx) => (
          <Text
            key={item.label || idx}
            style={[type.caption, { color: colors.textMuted, flex: 1, textAlign: 'center' }]}>
            {item.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  legendRow: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 3.5, borderRadius: 99 },
  labelsRow: { flexDirection: 'row', justifyContent: 'space-between' },
});
