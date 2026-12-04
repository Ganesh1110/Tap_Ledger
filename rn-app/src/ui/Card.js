import React from 'react';
import { StyleSheet, View } from 'react-native';
import { softShadow, useTheme } from './theme';

export default function Card({ children, style, padded = true, tone = 'surface' }) {
  const { colors, radius, space, isDark } = useTheme();
  const bg =
    tone === 'primary'
      ? colors.primary
      : tone === 'soft'
      ? colors.primarySoft
      : colors.surface;
  return (
    <View
      style={[
        {
          backgroundColor: bg,
          borderRadius: radius.lg,
          padding: padded ? space.lg : 0,
          borderWidth: isDark ? StyleSheet.hairlineWidth : 0,
          borderColor: colors.border,
        },
        !isDark && softShadow,
        style,
      ]}>
      {children}
    </View>
  );
}
