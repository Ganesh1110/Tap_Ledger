import { dark, light, radius, space } from '../ui/theme';

export const LightColors = {
  primary: light.primary,
  primaryVariant: light.primary,
  onPrimary: light.onPrimary,
  primaryContainer: light.primarySoft,
  onPrimaryContainer: light.primary,

  secondary: light.needs,
  onSecondary: '#FFFFFF',
  secondaryContainer: light.surfaceAlt,
  onSecondaryContainer: light.text,

  income: light.income,
  incomeContainer: light.incomeSoft,
  expense: light.expense,
  expenseContainer: light.expenseSoft,
  warning: light.warning,
  warningContainer: light.warningSoft,
  transfer: light.transfer,
  transferContainer: light.transferSoft,

  needs: light.needs,
  wants: light.wants,
  savings: light.savings,

  companionBg: light.companionBg,
  companionText: light.companionText,

  background: light.bg,
  surface: light.surface,
  surfaceContainerLow: light.surfaceAlt,
  surfaceContainer: light.surfaceAlt,
  surfaceContainerHigh: light.border,
  text: light.text,
  textMuted: light.textMuted,
  outline: light.border,
};

export const DarkColors = {
  primary: dark.primary,
  primaryVariant: dark.primary,
  onPrimary: dark.onPrimary,
  primaryContainer: dark.primarySoft,
  onPrimaryContainer: dark.text,

  secondary: dark.needs,
  onSecondary: '#082F49',
  secondaryContainer: dark.surfaceAlt,
  onSecondaryContainer: dark.text,

  income: dark.income,
  incomeContainer: dark.incomeSoft,
  expense: dark.expense,
  expenseContainer: dark.expenseSoft,
  warning: dark.warning,
  warningContainer: dark.warningSoft,
  transfer: dark.transfer,
  transferContainer: dark.transferSoft,

  needs: dark.needs,
  wants: dark.wants,
  savings: dark.savings,

  companionBg: dark.companionBg,
  companionText: dark.companionText,

  background: dark.bg,
  surface: dark.surface,
  surfaceContainerLow: dark.surfaceAlt,
  surfaceContainer: dark.surfaceAlt,
  surfaceContainerHigh: dark.border,
  text: dark.text,
  textMuted: dark.textMuted,
  outline: dark.border,
};

export const Spacing = {
  xxs: space.xs,
  xs: space.sm,
  sm: space.md,
  md: space.lg,
  lg: space.xl,
  xl: space.xxl,
};

export const Radius = radius;
