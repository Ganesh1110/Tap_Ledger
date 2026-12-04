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

export function InboxEmptyIllustration({ size = 84 }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 84 84">
      <Circle cx="42" cy="42" r="38" fill={colors.incomeSoft} />
      <Path
        d="M22 30H62L66 50V58C66 60.2 64.2 62 62 62H22C19.8 62 18 60.2 18 58V50L22 30Z"
        fill={colors.surface}
        stroke={colors.income}
        strokeWidth="2"
      />
      <Path d="M18 49H32L35 54H49L52 49H66" stroke={colors.income} strokeWidth="2" fill="none" />
      <Circle cx="56" cy="27" r="10" fill={colors.income} />
      <Path d="M51.5 27L54.5 30L60.5 24" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function RulesEmptyIllustration({ size = 84 }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 84 84">
      <Circle cx="42" cy="42" r="38" fill={colors.primarySoft} />
      <Rect x="20" y="25" width="44" height="34" rx="9" fill={colors.surface} stroke={colors.primary} strokeWidth="2" />
      <Path d="M28 36H44M28 45H38" stroke={colors.textMuted} strokeWidth="2.4" strokeLinecap="round" />
      <Rect x="47" y="32" width="12" height="8" rx="4" fill={colors.needs} />
      <Circle cx="56" cy="54" r="10" fill={colors.warning} />
      <Path d="M52 54H60M56 50V58" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

export function ReceiptEmptyIllustration({ size = 84 }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 84 84">
      <Circle cx="42" cy="42" r="38" fill={colors.surfaceAlt} />
      <Path
        d="M27 20H57V62L52 58L47 62L42 58L37 62L32 58L27 62V20Z"
        fill={colors.surface}
        stroke={colors.primary}
        strokeWidth="2"
      />
      <Path d="M34 31H50M34 39H46M34 47H43" stroke={colors.textMuted} strokeWidth="2.2" strokeLinecap="round" />
    </Svg>
  );
}

export function CalendarBillsIllustration({ size = 84 }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 84 84">
      <Circle cx="42" cy="42" r="38" fill={colors.warningSoft} />
      <Rect x="22" y="25" width="40" height="36" rx="8" fill={colors.surface} stroke={colors.warning} strokeWidth="2" />
      <Path d="M22 35H62M33 21V28M51 21V28" stroke={colors.warning} strokeWidth="2.2" strokeLinecap="round" />
      <Circle cx="34" cy="45" r="3.5" fill={colors.needs} />
      <Circle cx="46" cy="45" r="3.5" fill={colors.wants} />
      <Rect x="30" y="52" width="24" height="4" rx="2" fill={colors.surfaceAlt} />
    </Svg>
  );
}

export function VaultEmptyIllustration({ size = 84 }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 84 84">
      <Circle cx="42" cy="42" r="38" fill={colors.primarySoft} />
      <Rect x="22" y="25" width="40" height="34" rx="8" fill={colors.surface} stroke={colors.primary} strokeWidth="2" />
      <Circle cx="42" cy="42" r="9" fill={colors.primarySoft} stroke={colors.primary} strokeWidth="2" />
      <Circle cx="42" cy="42" r="3" fill={colors.primary} />
    </Svg>
  );
}
