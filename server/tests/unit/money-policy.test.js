import { describe, it, expect } from 'vitest';
import { PO_STATUSES } from '../../src/constants/enums.js';
import { LIMITS } from '../../src/constants/limits.js';
import { TRANSITIONS, assertTransition, canTransition } from '../../src/services/poPolicy.js';
import { calculateTotals, lineAmounts, receivedLineValue } from '../../src/utils/money.js';
import { istDate, istYear } from '../../src/utils/time.js';

describe('money', () => {
  it('PO-01 spec example: 20 x 250,000 paise at 1800 bps', () => {
    const line = lineAmounts(20, 250_000, 1_800);
    expect(line).toEqual({
      lineSubtotalPaise: 5_000_000,
      lineTaxPaise: 900_000,
      lineTotalPaise: 5_900_000,
    });
    expect(calculateTotals([line])).toEqual({
      subtotalPaise: 5_000_000,
      taxPaise: 900_000,
      totalPaise: 5_900_000,
    });
  });

  it('PO-02 half-up rounding per line; order tax is the sum of line taxes', () => {
    expect(lineAmounts(1, 1, 5_000).lineTaxPaise).toBe(1);
    expect(lineAmounts(1, 1, 4_999).lineTaxPaise).toBe(0);
    const lines = [lineAmounts(3, 333, 1_800), lineAmounts(7, 101, 500), lineAmounts(1, 1, 5_000)];
    // 999 * 0.18 = 179.82 -> 180; 707 * 0.05 = 35.35 -> 35; 0.5 -> 1
    expect(lines.map((l) => l.lineTaxPaise)).toEqual([180, 35, 1]);
    expect(calculateTotals(lines)).toEqual({
      subtotalPaise: 1_707,
      taxPaise: 216,
      totalPaise: 1_923,
    });
  });

  it('PO-03 amounts above MAX_SAFE_INTEGER within input limits give AMOUNT_OUT_OF_RANGE', () => {
    const maxLine = lineAmounts(LIMITS.quantityMax, LIMITS.unitPriceMaxPaise, LIMITS.taxRateMaxBps);
    expect(Number.isSafeInteger(maxLine.lineTotalPaise)).toBe(true);
    expect(() => calculateTotals(Array(LIMITS.linesMax).fill(maxLine))).toThrow(
      expect.objectContaining({ status: 422, code: 'AMOUNT_OUT_OF_RANGE' }),
    );
  });

  it('received value pro-rates half-up and a full receipt equals the line total', () => {
    expect(receivedLineValue(1_000, 1, 3)).toBe(333);
    expect(receivedLineValue(1_000, 2, 3)).toBe(667);
    expect(receivedLineValue(1_001, 1, 2)).toBe(501);
    expect(receivedLineValue(5_900_000, 20, 20)).toBe(5_900_000);
  });
});

describe('transition policy', () => {
  const allowed = [
    ['DRAFT', 'edit'],
    ['DRAFT', 'submit'],
    ['DRAFT', 'cancel'],
    ['PENDING_APPROVAL', 'approve'],
    ['PENDING_APPROVAL', 'reject'],
    ['APPROVED', 'order'],
    ['ORDERED', 'receive'],
    ['PARTIALLY_RECEIVED', 'receive'],
  ];

  it('PO-04 every allowed (status, action) pair is allowed', () => {
    for (const [status, action] of allowed) {
      expect(canTransition(status, action)).toBe(true);
      expect(() => assertTransition(status, action)).not.toThrow();
    }
  });

  it('PO-05 every other pair is rejected with 409 INVALID_TRANSITION', () => {
    const key = (s, a) => `${s}:${a}`;
    const ok = new Set(allowed.map(([s, a]) => key(s, a)));
    let rejected = 0;
    for (const status of PO_STATUSES) {
      for (const action of Object.keys(TRANSITIONS)) {
        if (ok.has(key(status, action))) continue;
        expect(canTransition(status, action)).toBe(false);
        expect(() => assertTransition(status, action)).toThrow(
          expect.objectContaining({ status: 409, code: 'INVALID_TRANSITION' }),
        );
        rejected += 1;
      }
    }
    expect(rejected).toBe(PO_STATUSES.length * Object.keys(TRANSITIONS).length - allowed.length);
    expect(canTransition('DRAFT', 'delete')).toBe(false);
  });
});

describe('IST calendar', () => {
  it('uses Asia/Kolkata for the date and PO year', () => {
    expect(istDate(new Date('2026-12-31T18:29:59Z'))).toBe('2026-12-31');
    expect(istDate(new Date('2026-12-31T18:30:00Z'))).toBe('2027-01-01');
    expect(istYear(new Date('2026-12-31T18:30:00Z'))).toBe('2027');
  });
});
