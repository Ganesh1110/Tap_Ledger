/**
 * Explicit Asia/Kolkata (IST, UTC+05:30) date/time utilities.
 * Uses pure integer offset math so behavior is identical across iOS, Android, and Jest.
 */
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
export const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function getIstDateParts(epochMillis = Date.now()) {
  const shifted = new Date(epochMillis + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1, // 1..12
    day: shifted.getUTCDate(), // 1..31
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
  };
}

export function getIstTodayParts() {
  return getIstDateParts(Date.now());
}

export function getDaysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatIstDate(epochMillis) {
  const { year, month, day } = getIstDateParts(epochMillis);
  return `${String(day).padStart(2, '0')} ${MONTH_SHORT[month - 1]} ${year}`;
}

export function formatMonthYear(year, month) {
  return `${MONTH_FULL[month - 1]} ${year}`;
}
