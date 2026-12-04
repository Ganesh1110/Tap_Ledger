import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, LayoutGrid, PieChart, Plus, Receipt, TrendingUp } from 'lucide-react-native';
import { softShadow, useTheme } from './theme';

const ICONS = {
  home: Home,
  activity: Receipt,
  budgets: PieChart,
  insights: TrendingUp,
  more: LayoutGrid,
};

export default function FloatingTabBar({ tabs, activeKey, onSelectTab, onPressAdd }) {
  const { colors, radius, font } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: Math.max(insets.bottom, 8) + 8 }]}>
      <View
        style={[
          styles.bar,
          {
            backgroundColor: colors.surface,
            borderRadius: radius.xl,
            borderColor: colors.border,
          },
          softShadow,
        ]}>
        {tabs.map(tab => {
          const focused = activeKey === tab.key;
          const Icon = ICONS[tab.key] ?? Home;

          return (
            <Pressable
              key={tab.key}
              onPress={() => onSelectTab(tab.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={tab.label}
              style={[
                styles.item,
                focused && {
                  backgroundColor: colors.primarySoft,
                  borderRadius: radius.pill,
                },
              ]}>
              <Icon
                size={20}
                color={focused ? colors.primary : colors.textMuted}
                strokeWidth={focused ? 2.4 : 2}
              />
              {focused && (
                <Text
                  style={{
                    fontFamily: font.bold,
                    fontSize: 12,
                    color: colors.primary,
                    marginLeft: 5,
                  }}>
                  {tab.label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>

      {onPressAdd && (
        <Pressable
          onPress={onPressAdd}
          accessibilityRole="button"
          accessibilityLabel="Log Entry"
          style={[
            styles.addFab,
            { backgroundColor: colors.primary, borderRadius: radius.pill },
            softShadow,
          ]}>
          <Plus size={24} color={colors.onPrimary} strokeWidth={2.6} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    padding: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 11,
  },
  addFab: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
