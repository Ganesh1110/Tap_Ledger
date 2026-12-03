/**
 * Integer paise formatting & parsing (zero floating-point math).
 * 1 Rupee = 100 Paise. Max cap = ₹100 Crores.
 */
export const MAX_SANITY_PAISE = 1000000000000; // 100_00_00_000_00

export function parseRupeesToPaise(raw, allowZero = false) {
  if (raw === null || raw === undefined) {
    if (allowZero) return 0;
    throw new Error('Empty amount');
  }
  const cleaned = String(raw)
    .trim()
    .replace(/\/-\s*$/, '')
    .replace(/[₹,\s]|Rs\.?|INR/gi, '')
    .trim();

  if (!cleaned) {
    if (allowZero) return 0;
    throw new Error('Empty amount');
  }

  const parts = cleaned.split('.');
  if (parts.length > 2) {
    throw new Error('Multiple decimal points');
  }

  const wholeStr = parts[0] === '' ? '0' : parts[0];
  if (!/^\d+$/.test(wholeStr)) {
    throw new Error('Invalid digits');
  }

  const fractionStr = parts.length === 2 ? parts[1] : '';
  if (fractionStr && !/^\d+$/.test(fractionStr)) {
    throw new Error('Invalid decimal digits');
  }
  if (fractionStr.length > 2) {
    throw new Error('Maximum 2 decimal places');
  }

  const wholePart = Number.parseInt(wholeStr, 10);
  const paddedFraction = Number.parseInt(fractionStr.padEnd(2, '0'), 10);
  const totalPaise = wholePart * 100 + paddedFraction;

  if (!allowZero && totalPaise <= 0) {
    throw new Error('Amount must be greater than zero');
  }
  if (totalPaise > MAX_SANITY_PAISE) {
    throw new Error('Amount exceeds ₹100 Cr cap');
  }
  return totalPaise;
}

function formatIndianNumber(wholeRupees) {
  const s = String(wholeRupees);
  if (s.length <= 3) return s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3);
  let formattedRest = '';
  for (let i = 0; i < rest.length; i++) {
    if (i > 0 && (rest.length - i) % 2 === 0) {
      formattedRest += ',';
    }
    formattedRest += rest[i];
  }
  return `${formattedRest},${last3}`;
}

export function formatPaiseToRupees(paise, { showSign = false, includeSymbol = true } = {}) {
  const safePaise = Math.trunc(paise || 0);
  const isNegative = safePaise < 0;
  const absPaise = Math.abs(safePaise);
  const wholeRupees = Math.floor(absPaise / 100);
  const fractionPaise = absPaise % 100;

  const prefix = isNegative ? '-' : showSign && safePaise > 0 ? '+' : '';
  const symbol = includeSymbol ? '₹' : '';
  const fractionStr = String(fractionPaise).padStart(2, '0');
  return `${prefix}${symbol}${formatIndianNumber(wholeRupees)}.${fractionStr}`;
}
