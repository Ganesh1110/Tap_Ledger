import { Platform, useColorScheme } from 'react-native';

export const font = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
};

export const light = {
  bg: '#F5F3FF',
  surface: '#FFFFFF',
  surfaceAlt: '#EFEBFF',
  text: '#1B1B2F',
  textMuted: '#6B6B85',
  border: '#E7E3F7',
  primary: '#6C5CE7',
  primarySoft: '#E9E5FF',
  onPrimary: '#FFFFFF',
  income: '#16A34A',
  incomeSoft: '#DCFCE7',
  expense: '#E11D48',
  expenseSoft: '#FFE4E6',
  warning: '#F5A524',
  warningSoft: '#FEF3C7',
  transfer: '#0284C7',
  transferSoft: '#E0F2FE',
  needs: '#5B8DEF',
  wants: '#FF7AA8',
  savings: '#2EC4A6',
  companionBg: '#FEF9C3',
  companionText: '#713F12',
};

export const dark = {
  bg: '#0D0F1C',
  surface: '#171A2E',
  surfaceAlt: '#1F2340',
  text: '#F3F4FF',
  textMuted: '#9AA0C3',
  border: '#262B4A',
  primary: '#8B7CFF',
  primarySoft: '#2A2656',
  onPrimary: '#120F2E',
  income: '#34D399',
  incomeSoft: '#064E3B',
  expense: '#FB7185',
  expenseSoft: '#881337',
  warning: '#FBBF24',
  warningSoft: '#78350F',
  transfer: '#38BDF8',
  transferSoft: '#075985',
  needs: '#7AA5FF',
  wants: '#FF8FB7',
  savings: '#4DD9BC',
  companionBg: '#2A2310',
  companionText: '#FEF08A',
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
