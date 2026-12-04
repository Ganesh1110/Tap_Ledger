import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { useTheme } from './theme';

/**
 * Lightweight SVG bar chart for Insights (Income vs Spend) and Activity (7-day spend).
 * items: [{ label: string, primaryPaise: number, secondaryPaise?: number }]
 */
export default function SpendBarChart({
  items = [],
  height = 96,
  primaryColor,
  secondaryColor,
}) {
  const { colors, type } = useTheme();
  const barColor1 = primaryColor || colors.primary;
  const barColor2 = secondaryColor || colors.expense;

  const maxVal = Math.max(
    1,
    ...items.map(i => Math.max(i.primaryPaise || 0, i.secondaryPaise || 0)),
  );

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height }}>
        {items.map((item, idx) => {
          const h1 = Math.max(4, Math.round(((item.primaryPaise || 0) / maxVal) * (height - 8)));
          const hasSecond = item.secondaryPaise !== undefined;
          const h2 = hasSecond
            ? Math.max(4, Math.round(((item.secondaryPaise || 0) / maxVal) * (height - 8)))
            : 0;
          const svgWidth = hasSecond ? 24 : 16;

          return (
            <View key={`${item.label}-${idx}`} style={{ alignItems: 'center', flex: 1 }}>
              <Svg width={svgWidth} height={height}>
                <Rect
                  x={hasSecond ? 2 : 2}
                  y={height - h1}
                  width={hasSecond ? 9 : 12}
                  height={h1}
                  rx={4}
                  fill={barColor1}
                />
                {hasSecond && (
                  <Rect
                    x={13}
                    y={height - h2}
                    width={9}
                    height={h2}
                    rx={4}
                    fill={barColor2}
                  />
                )}
              </Svg>
            </View>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {items.map((item, idx) => (
          <Text
            key={`lbl-${item.label}-${idx}`}
            style={[type.caption, { color: colors.textMuted, flex: 1, textAlign: 'center', fontSize: 11 }]}>
            {item.label}
          </Text>
        ))}
      </View>
    </View>
  );
}
