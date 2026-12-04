import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from './theme';

export function WelcomeIllustration({ size = 120 }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Circle cx="60" cy="60" r="54" fill={colors.primarySoft} />
      <Rect x="28" y="38" width="64" height="46" rx="12" fill={colors.surface} stroke={colors.primary} strokeWidth="2.5" />
      <Rect x="38" y="50" width="22" height="6" rx="3" fill={colors.needs} />
      <Rect x="38" y="61" width="38" height="6" rx="3" fill={colors.wants} />
      <Rect x="38" y="72" width="28" height="6" rx="3" fill={colors.savings} />
      <Circle cx="86" cy="40" r="14" fill={colors.savings} />
      <Path d="M80 40l4 4 8-8" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function PrivacyIllustration({ size = 104 }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 104 104">
      <Circle cx="52" cy="52" r="46" fill={colors.primarySoft} />
      <Path
        d="M52 20L76 30V50C76 66 65.5 78.5 52 84C38.5 78.5 28 66 28 50V30L52 20Z"
        fill={colors.surface}
        stroke={colors.primary}
        strokeWidth="2.5"
      />
      <Rect x="43" y="49" width="18" height="15" rx="4" fill={colors.primary} />
      <Path
        d="M46 49V44C46 40.7 48.7 38 52 38C55.3 38 58 40.7 58 44V49"
        stroke={colors.primary}
        strokeWidth="2.5"
        fill="none"
      />
    </Svg>
  );
}

export function EmptyIllustration({ size = 84 }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 84 84">
      <Circle cx="42" cy="42" r="38" fill={colors.surfaceAlt} />
      <Rect x="22" y="26" width="40" height="32" rx="8" fill={colors.surface} stroke={colors.border} strokeWidth="2" />
      <Rect x="29" y="35" width="26" height="5" rx="2.5" fill={colors.primarySoft} />
      <Rect x="29" y="45" width="16" height="5" rx="2.5" fill={colors.needs} />
      <Circle cx="58" cy="54" r="10" fill={colors.primary} />
      <Path d="M58 50V58M54 54H62" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}
