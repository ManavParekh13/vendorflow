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

// Same half-up, per-line rule as the server (BUSINESS_RULES.md §3). Only ever shown as an
// estimate: the totals stored by the server are authoritative.
export function estimateTotals(lines) {
  let subtotal = 0n;
  let tax = 0n;
  for (const { quantity, unitPricePaise, taxRateBps } of lines) {
    const lineSubtotal = BigInt(quantity) * BigInt(unitPricePaise);
    subtotal += lineSubtotal;
    tax += (lineSubtotal * BigInt(taxRateBps) + 5000n) / 10000n;
  }
  const total = subtotal + tax;
  const safe = total <= BigInt(Number.MAX_SAFE_INTEGER);
  return safe
    ? { subtotalPaise: Number(subtotal), taxPaise: Number(tax), totalPaise: Number(total) }
    : null;
}

/** "18" -> 1800 basis points; a percentage has the same shape as a rupee amount. */
export const parsePercentToBps = parseRupees;

/** 1800 -> "18%", 1250 -> "12.5%". */
export const formatBps = (bps) => `${(bps / 100).toString()}%`;
