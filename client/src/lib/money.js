// Money is integer paise everywhere; rupees exist only here, for display and input (CLAUDE.md).
// Parsing works on the digit string, never on floats.

// Digits with no separators, Western grouping (1,250,000) or Indian grouping (12,50,000).
const RUPEES =
  /^(?<whole>\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.(?<fraction>\d{1,2}))?$/;

/** "1,250.50" -> 125050. Returns null for anything that is not a non-negative amount with at most 2 decimals. */
export function parseRupees(input) {
  const text = String(input ?? '').trim();
  const match = RUPEES.exec(text);
  if (!match) return null;
  const whole = match.groups.whole.replaceAll(',', '');
  const fraction = (match.groups.fraction ?? '').padEnd(2, '0');
  const paise = BigInt(whole) * 100n + BigInt(fraction);
  return paise <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(paise) : null;
}

const groups = new Intl.NumberFormat('en-IN');

/** 125050 -> "₹1,250.50" (Indian digit grouping). */
export function formatPaise(paise) {
  if (!Number.isSafeInteger(paise)) return '—';
  const sign = paise < 0 ? '-' : '';
  const abs = BigInt(Math.abs(paise));
  const rupees = groups.format(abs / 100n);
  const fraction = String(abs % 100n).padStart(2, '0');
  return `${sign}₹${rupees}.${fraction}`;
}
