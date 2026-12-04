import { Platform, useColorScheme } from 'react-native';

export const font = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
};

export const light = {
  bg: '#F8F5EE',
  surface: '#FFFFFF',
  surfaceAlt: '#F1ECE1',
  text: '#1F1B16',
  textMuted: '#7A7267',
  border: '#E6DFD1',
  primary: '#2D6A4F',
  primarySoft: '#E6F2EC',
  onPrimary: '#FFFFFF',
  positive: '#2D6A4F',
  income: '#2D6A4F',
  incomeSoft: '#E6F2EC',
  expense: '#C94A2D',
  expenseSoft: '#FCECE8',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  transfer: '#2563EB',
  transferSoft: '#EFF6FF',
  heroBg: '#211D18',
  heroText: '#FAF7F0',
  heroMuted: '#B8AFA3',
  heroGold: '#EAB308',
  needs: '#3B82F6',
  wants: '#EC4899',
  savings: '#14B8A6',
  companionBg: '#FEF3D6',
  companionText: '#6B4214',
};

export const dark = {
  bg: '#141210',
  surface: '#1F1C18',
  surfaceAlt: '#2A2620',
  text: '#FAF7F0',
  textMuted: '#A89F91',
  border: '#342F28',
  primary: '#52B788',
  primarySoft: '#1B3B2B',
  onPrimary: '#0E1A14',
  positive: '#52B788',
  income: '#52B788',
  incomeSoft: '#1B3B2B',
  expense: '#F87171',
  expenseSoft: '#451A1A',
  warning: '#FBBF24',
  warningSoft: '#452A08',
  transfer: '#60A5FA',
  transferSoft: '#172554',
  heroBg: '#28231D',
  heroText: '#FAF7F0',
  heroMuted: '#B8AFA3',
  heroGold: '#FACC15',
  needs: '#60A5FA',
  wants: '#F472B6',
  savings: '#2DD4BF',
  companionBg: '#2E2614',
  companionText: '#FDE68A',
};

export const radius = { sm: 12, md: 18, lg: 24, xl: 32, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const type = {
  display: { fontFamily: font.extrabold, fontSize: 34, letterSpacing: -0.8 },
  title: { fontFamily: font.bold, fontSize: 22, letterSpacing: -0.4 },
  heading: { fontFamily: font.bold, fontSize: 17 },
  body: { fontFamily: font.medium, fontSize: 15 },
  caption: { fontFamily: font.medium, fontSize: 12.5, letterSpacing: 0.2 },
  label: {
    fontFamily: font.bold,
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
};

export const softShadow = Platform.select({
  ios: {
    shadowColor: '#2B1F6B',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  android: { elevation: 3 },
});

// Reserve this much bottom padding in lists so the floating tab bar never covers content
export const TAB_BAR_SPACE = 120;

export function useTheme() {
  const isDark = useColorScheme() === 'dark';
  return { colors: isDark ? dark : light, isDark, radius, space, type, font };
}
