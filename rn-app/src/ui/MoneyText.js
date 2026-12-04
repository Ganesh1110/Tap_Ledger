import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text } from 'react-native';

export function formatINR(paise, { showPaise = true, showSign = false } = {}) {
  const safe = Math.trunc(paise || 0);
  const neg = safe < 0;
  const abs = Math.abs(safe);
  const rupees = showPaise ? Math.floor(abs / 100) : Math.round(abs / 100);
  const p = abs % 100;
  const s = String(rupees);
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const grouped = rest ? `${rest},${last3}` : last3;
  const sign = neg ? '-' : showSign && safe > 0 ? '+' : '';
  return `${sign}₹${grouped}${showPaise ? '.' + String(p).padStart(2, '0') : ''}`;
}

export default function MoneyText({
  paise,
  masked = false,
  showPaise = true,
  showSign = false,
  revealMs = 3000,
  style,
  ...rest
}) {
  const [revealed, setRevealed] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const hidden = masked && !revealed;
  const peek = () => {
    if (!masked) return;
    setRevealed(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setRevealed(false), revealMs);
  };

  return (
    <Pressable
      disabled={!masked}
      onPress={peek}
      hitSlop={8}
      accessibilityLabel={hidden ? 'Amount hidden. Tap to reveal.' : undefined}>
      <Text style={[{ fontVariant: ['tabular-nums'] }, style]} {...rest}>
        {hidden ? '₹ ••••••' : formatINR(paise, { showPaise, showSign })}
      </Text>
    </Pressable>
  );
}
