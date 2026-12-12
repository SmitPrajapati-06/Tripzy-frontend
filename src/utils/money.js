/*
 * Money is handled as INTEGER MINOR UNITS (paise for INR) everywhere.
 *
 * - parseAmount turns what the user typed ("1,000.50") into 100050 using
 *   string/integer operations only. It never goes through a float, never
 *   rounds, and rejects anything ambiguous (3 decimals, exponents, NaN…).
 * - formatMinor renders 100050 as "₹1,000.50" via BigInt, so the digits shown
 *   are exactly the stored ones.
 * - Sums use plain integer addition (exact up to Number.MAX_SAFE_INTEGER, far
 *   above the server's per-expense limit).
 */

export const MINOR_DIGITS = { INR: 2 };
export const MAX_AMOUNT_MINOR = 1_000_000_000; // mirrors EXPENSE_MAX_AMOUNT_MINOR (₹1,00,00,000)
const MAX_INTEGER_DIGITS = 13;

const digitsFor = (currency) => MINOR_DIGITS[currency] ?? 2;

/**
 * Parse a user-entered amount.
 * @returns {{ minor: number } | { error: string }}
 */
export function parseAmount(input, { currency = 'INR', max = MAX_AMOUNT_MINOR, allowZero = false } = {}) {
  const digits = digitsFor(currency);
  const text = String(input ?? '')
    .trim()
    .replace(/^₹\s*/, '')
    .replace(/,/g, '');
  if (text === '') return { error: 'Enter an amount' };
  if (text.startsWith('-')) return { error: "Amount can't be negative" };
  const match = /^(\d+)(?:\.(\d*))?$/.exec(text) ?? /^()\.(\d+)$/.exec(text);
  if (!match) return { error: 'Enter a valid amount, like 1250 or 1250.50' };
  const [, whole = '', fraction = ''] = match;
  if (fraction.length > digits) return { error: `Use at most ${digits} decimal places` };
  const wholeDigits = whole.replace(/^0+(?=\d)/, '') || '0';
  if (wholeDigits.length > MAX_INTEGER_DIGITS) return { error: 'That amount is too large' };
  const minor = BigInt(wholeDigits) * 10n ** BigInt(digits) + BigInt((fraction || '').padEnd(digits, '0') || '0');
  if (minor === 0n && !allowZero) return { error: 'Amount must be greater than zero' };
  if (minor > BigInt(max)) return { error: `The maximum is ${formatMinor(max, currency)}` };
  return { minor: Number(minor) };
}

/** Exact currency formatting of integer minor units: 100050 -> "₹1,000.50". */
export function formatMinor(minor, currency = 'INR', { hideZeroFraction = false } = {}) {
  if (minor === null || minor === undefined || !Number.isInteger(minor)) return '—';
  const digits = digitsFor(currency);
  const scale = 10n ** BigInt(digits);
  const value = BigInt(minor);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / scale;
  const fraction = (abs % scale).toString().padStart(digits, '0');
  const formatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: hideZeroFraction && fraction === '0'.repeat(digits) ? 0 : digits,
    maximumFractionDigits: digits,
  });
  // Format the integer part with Intl (grouping + symbol), then put the exact
  // fraction digits in place of Intl's.
  const parts = formatter.formatToParts(whole).map((part) => (part.type === 'fraction' ? fraction : part.value));
  return `${negative ? '-' : ''}${parts.join('')}`;
}

/** Minor units as plain editable text: 100050 -> "1000.50", 100000 -> "1000". */
export function minorToInput(minor, currency = 'INR') {
  if (!Number.isInteger(minor)) return '';
  const digits = digitsFor(currency);
  const scale = 10n ** BigInt(digits);
  const value = BigInt(minor);
  const whole = value / scale;
  const fraction = (value % scale).toString().padStart(digits, '0');
  return /^0+$/.test(fraction) ? whole.toString() : `${whole}.${fraction}`;
}

export const sumMinor = (values) => values.reduce((total, v) => total + (Number.isInteger(v) ? v : 0), 0);

/* --- Percentages as basis points (1% = 100) ------------------------------------------ */

/** 0–100 with up to two decimals; 0% is allowed (the total must be exactly 100%). */
export function parsePercent(input) {
  const text = String(input ?? '').trim().replace(/%$/, '');
  if (text === '') return { error: 'Enter a percentage' };
  const match = /^(\d{1,3})(?:\.(\d{0,2}))?$/.exec(text);
  if (!match) return { error: 'Use a number like 25 or 33.33' };
  const bp = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0') || '0');
  if (bp > 10_000) return { error: "Can't be more than 100%" };
  return { bp };
}

export function formatPercent(bp) {
  if (!Number.isInteger(bp)) return '—';
  const whole = Math.trunc(bp / 100);
  const fraction = String(bp % 100).padStart(2, '0');
  return fraction === '00' ? `${whole}%` : `${whole}.${fraction.replace(/0$/, '')}%`;
}

export const bpToInput = (bp) => (Number.isInteger(bp) ? formatPercent(bp).replace('%', '') : '');

/** Whole-number shares; 0 is allowed (the total must still be above zero). */
export function parseShares(input) {
  const text = String(input ?? '').trim();
  if (!/^\d{1,7}$/.test(text)) return { error: 'Use a whole number' };
  const shares = Number(text);
  if (shares > 1_000_000) return { error: 'At most 1,000,000' };
  return { shares };
}
