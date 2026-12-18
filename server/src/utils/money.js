import { unprocessable } from './errors.js';

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

// Every stored amount must be a safe integer; BigInt intermediates never overflow (D-02, D-22).
export function toSafeNumber(value) {
  if (value < 0n || value > MAX_SAFE) {
    throw unprocessable('AMOUNT_OUT_OF_RANGE', 'The computed amount is too large');
  }
  return Number(value);
}

// lineTax = (lineSubtotal x taxRateBps + 5000) div 10000: half-up, per line (BUSINESS_RULES.md §3).
export function lineAmounts(orderedQuantity, unitPricePaise, taxRateBps) {
  const subtotal = BigInt(orderedQuantity) * BigInt(unitPricePaise);
  const tax = (subtotal * BigInt(taxRateBps) + 5000n) / 10000n;
  return {
    lineSubtotalPaise: toSafeNumber(subtotal),
    lineTaxPaise: toSafeNumber(tax),
    lineTotalPaise: toSafeNumber(subtotal + tax),
  };
}

export function calculateTotals(lines) {
  let subtotal = 0n;
  let tax = 0n;
  for (const line of lines) {
    subtotal += BigInt(line.lineSubtotalPaise);
    tax += BigInt(line.lineTaxPaise);
  }
  return {
    subtotalPaise: toSafeNumber(subtotal),
    taxPaise: toSafeNumber(tax),
    totalPaise: toSafeNumber(subtotal + tax),
  };
}

// Value of `received` out of `ordered` units of a line, half-up (CR-25). A fully received line
// contributes exactly its lineTotal.
export const receivedLineValue = (lineTotalPaise, receivedQuantity, orderedQuantity) =>
  toSafeNumber(
    (2n * BigInt(lineTotalPaise) * BigInt(receivedQuantity) + BigInt(orderedQuantity)) /
      (2n * BigInt(orderedQuantity)),
  );
