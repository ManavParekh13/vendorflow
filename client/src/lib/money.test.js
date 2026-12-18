import { describe, expect, it } from 'vitest';
import { estimateTotals, formatPaise, parseRupees } from './money.js';

describe('CLI-01 rupee input to paise and back', () => {
  it.each([
    ['12.5', 1250],
    ['0.01', 1],
    ['1,250.00', 125000],
    ['1250', 125000],
    ['12,50,000', 125000000],
    ['1,250,000', 125000000],
    [' 7 ', 700],
  ])('parses %j as %d paise', (input, paise) => {
    expect(parseRupees(input)).toBe(paise);
  });

  it.each(['1.005', '-1', 'abc', '', '1.2.3', '12,34', '1,2345', '9007199254740992'])(
    'rejects %j',
    (input) => {
      expect(parseRupees(input)).toBeNull();
    },
  );

  it('formats with Indian grouping and round-trips', () => {
    expect(formatPaise(125050)).toBe('₹1,250.50');
    expect(formatPaise(1)).toBe('₹0.01');
    expect(formatPaise(1_00_00_000_00)).toBe('₹1,00,00,000.00');
    for (const paise of [0, 1, 99, 1250, 125000, 5_000_000, Number.MAX_SAFE_INTEGER]) {
      expect(parseRupees(formatPaise(paise).slice(1))).toBe(paise);
    }
  });
});

describe('estimateTotals mirrors the server rounding', () => {
  it('rounds tax half-up per line, as in PO-07', () => {
    // Server PO-07: 20 x 250,000 @ 18% and 3 x 1,001 @ 5% -> 5,003,003 / 900,150 / 5,903,153.
    expect(
      estimateTotals([
        { quantity: 20, unitPricePaise: 250_000, taxRateBps: 1_800 },
        { quantity: 3, unitPricePaise: 1_001, taxRateBps: 500 },
      ]),
    ).toEqual({ subtotalPaise: 5_003_003, taxPaise: 900_150, totalPaise: 5_903_153 });
  });

  it('returns null when the total leaves the safe-integer range', () => {
    expect(
      estimateTotals([
        { quantity: 1_000_000, unitPricePaise: Number.MAX_SAFE_INTEGER, taxRateBps: 0 },
      ]),
    ).toBeNull();
  });
});
