import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  Baby,
  BookOpen,
  Briefcase,
  Car,
  Coffee,
  Dumbbell,
  Film,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  HelpCircle,
  Home,
  Landmark,
  Layers,
  Music,
  PawPrint,
  PiggyBank,
  Plane,
  Repeat,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Tag,
  TrendingUp,
  Utensils,
  Wrench,
  Zap,
} from 'lucide-react-native';
import { useTheme } from './theme';

const ICON_COMPONENTS = {
  ShoppingBasket,
  Home,
  Zap,
  Car,
  Utensils,
  Film,
  ShoppingBag,
  ShieldCheck,
  TrendingUp,
  HeartPulse,
  Plane,
  GraduationCap,
  Dumbbell,
  PawPrint,
  Gift,
  Repeat,
  Coffee,
  Smartphone,
  Briefcase,
  Baby,
  Landmark,
  BookOpen,
  Wrench,
  Music,
  Gamepad2,
  Shirt,
  Layers,
  Sparkles,
  PiggyBank,
  Tag,
};

export const CATEGORY_ICON_OPTIONS = [
  { key: 'ShoppingBasket', label: 'Groceries' },
  { key: 'Home', label: 'Housing' },
  { key: 'Zap', label: 'Bills' },
  { key: 'Car', label: 'Transport' },
  { key: 'Utensils', label: 'Dining' },
  { key: 'Coffee', label: 'Cafe' },
  { key: 'Film', label: 'Media' },
  { key: 'ShoppingBag', label: 'Shopping' },
  { key: 'Shirt', label: 'Apparel' },
  { key: 'ShieldCheck', label: 'Emergency' },
  { key: 'TrendingUp', label: 'Invest' },
  { key: 'PiggyBank', label: 'Savings' },
  { key: 'HeartPulse', label: 'Health' },
  { key: 'Plane', label: 'Travel' },
  { key: 'GraduationCap', label: 'Education' },
  { key: 'Dumbbell', label: 'Fitness' },
  { key: 'PawPrint', label: 'Pets' },
  { key: 'Gift', label: 'Gifts' },
  { key: 'Repeat', label: 'Subs' },
  { key: 'Smartphone', label: 'Tech' },
  { key: 'Briefcase', label: 'Work' },
  { key: 'Baby', label: 'Family' },
  { key: 'Landmark', label: 'Bank/Tax' },
  { key: 'Wrench', label: 'Repairs' },
  { key: 'BookOpen', label: 'Books' },
  { key: 'Music', label: 'Music' },
  { key: 'Gamepad2', label: 'Gaming' },
  { key: 'Tag', label: 'Other' },
];

const KEYWORD_ICON_RULES = [
  [/grocer|food|mart|supermarket|veg|ration|milk|dairy/, 'ShoppingBasket'],
  [/rent|hous|home|mortgage|flat|society|apartment/, 'Home'],
  [/util|bill|electric|water|gas|internet|wifi|broadband|recharge/, 'Zap'],
  [/transport|fuel|petrol|diesel|uber|ola|metro|cab|auto|commute|parking|toll/, 'Car'],
  [/dining|restaurant|eat|zomato|swiggy|lunch|dinner|breakfast|meal/, 'Utensils'],
  [/coffee|cafe|tea|chai|snack|bakery/, 'Coffee'],
  [/entertain|ott|movie|cinema|netflix|spotify|prime|hotstar/, 'Film'],
  [/shop|amazon|flipkart|mall|retail/, 'ShoppingBag'],
  [/cloth|apparel|fashion|shoe|wear/, 'Shirt'],
  [/emergenc|shield|insur/, 'ShieldCheck'],
  [/invest|mutual|stock|sip|gold|nps|ppf|fd|equity/, 'TrendingUp'],
  [/sav|goal|reserve|stash/, 'PiggyBank'],
  [/health|medic|doctor|hospital|pharma|clinic|dental|lab/, 'HeartPulse'],
  [/travel|flight|hotel|trip|vacation|train|irctc|holiday/, 'Plane'],
  [/edu|tuition|school|college|course|study|exam/, 'GraduationCap'],
  [/book|read|magazine/, 'BookOpen'],
  [/gym|fit|sport|yoga|workout|run/, 'Dumbbell'],
  [/pet|vet|dog|cat/, 'PawPrint'],
  [/gift|donat|charity|birthday|wedding/, 'Gift'],
  [/sub|member|plan|renew/, 'Repeat'],
  [/phone|mobile|tech|laptop|gadget|electronic/, 'Smartphone'],
  [/work|office|business|freelance|client/, 'Briefcase'],
  [/kid|baby|child|daycare|toy/, 'Baby'],
  [/tax|bank|fee|loan|emi|interest/, 'Landmark'],
  [/repair|maint|plumb|service|clean|hardware/, 'Wrench'],
  [/music|concert|audio/, 'Music'],
  [/game|gaming|steam|playstation|xbox/, 'Gamepad2'],
];

export function resolveCategoryIconKey(category) {
  if (category?.icon && ICON_COMPONENTS[category.icon]) {
    return category.icon;
  }
  const name = (category?.name || '').toLowerCase();
  for (const [pattern, iconKey] of KEYWORD_ICON_RULES) {
    if (pattern.test(name)) {
      return iconKey;
    }
  }
  if (category?.bucket === 'NEEDS') return 'Layers';
  if (category?.bucket === 'WANTS') return 'Sparkles';
  if (category?.bucket === 'SAVINGS') return 'PiggyBank';
  return 'Tag';
}

export function getBucketTint(bucket, colors) {
  if (bucket === 'NEEDS') return colors.needs;
  if (bucket === 'WANTS') return colors.wants;
  if (bucket === 'SAVINGS') return colors.savings;
  return colors.primary;
}

export function CategoryIcon({
  category,
  kind,
  iconKey,
  size = 36,
  iconSize,
  colorOverride,
  style,
}) {
  const { colors } = useTheme();
  const resolvedIconSize = iconSize || Math.round(size * 0.5);

  let IconComponent = Tag;
  let tint = colors.primary;

  if (iconKey && ICON_COMPONENTS[iconKey]) {
    IconComponent = ICON_COMPONENTS[iconKey];
    tint = colorOverride || (category ? getBucketTint(category.bucket, colors) : colors.primary);
  } else if (kind === 'INCOME') {
    IconComponent = ArrowDownLeft;
    tint = colorOverride || colors.positive;
  } else if (kind === 'TRANSFER') {
    IconComponent = ArrowLeftRight;
    tint = colorOverride || colors.textMuted;
  } else if (!category && kind === 'EXPENSE') {
    IconComponent = HelpCircle;
    tint = colorOverride || colors.warning;
  } else {
    const key = resolveCategoryIconKey(category);
    IconComponent = ICON_COMPONENTS[key] || Tag;
    tint = colorOverride || getBucketTint(category?.bucket, colors);
  }

  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: `${tint}18`,
          borderColor: `${tint}30`,
        },
        style,
      ]}>
      <IconComponent size={resolvedIconSize} color={tint} strokeWidth={2.1} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
