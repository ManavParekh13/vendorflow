import { describe, expect, it } from 'vitest';
import { formatPaise, parseRupees } from './money.js';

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
