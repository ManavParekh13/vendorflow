import { describe, it, expect, vi, afterEach } from 'vitest';
import { canEditDraft, canOrder, canReceive, decisionBlocker } from './permissions';
import { formatCalendarDate, todayIst } from './format';

const officer = { _id: 'u1', role: 'PROCUREMENT_OFFICER' };
const other = { _id: 'u2', role: 'PROCUREMENT_OFFICER' };
const approver = { _id: 'u3', role: 'APPROVER' };
const admin = { _id: 'u4', role: 'ADMIN' };
const po = (status, totalPaise = 1_000, createdBy = { _id: 'u1', name: 'Creator' }) => ({
  status,
  totalPaise,
  createdBy,
});

afterEach(() => vi.useRealTimers());

// CLI-02: the UI mirrors the server policy (BUSINESS_RULES.md §4) so it hides refused actions.
describe('CLI-02 client permission mirror', () => {
  it('drafts are editable by their creator or an admin only', () => {
    expect(canEditDraft(officer, po('DRAFT'))).toBe(true);
    expect(canEditDraft(admin, po('DRAFT'))).toBe(true);
    expect(canEditDraft(other, po('DRAFT'))).toBe(false);
    expect(canEditDraft(approver, po('DRAFT', 1_000, 'u3'))).toBe(false);
    expect(canEditDraft(officer, po('PENDING_APPROVAL'))).toBe(false);
  });

  it('decisions: self-approval and the 5,000,000-paise officer threshold', () => {
    expect(decisionBlocker(officer, po('PENDING_APPROVAL'))).toMatch(/your own/);
    expect(decisionBlocker(other, po('PENDING_APPROVAL', 4_999_999))).toBeNull();
    expect(decisionBlocker(other, po('PENDING_APPROVAL', 5_000_000))).toMatch(/approver or admin/);
    expect(decisionBlocker(approver, po('PENDING_APPROVAL', 5_000_000))).toBeNull();
    expect(decisionBlocker(admin, po('PENDING_APPROVAL', 9_000_000))).toBeNull();
    expect(decisionBlocker(approver, po('APPROVED'))).toBe('not pending');
  });

  it('only buyers order APPROVED POs and receive ORDERED or PARTIALLY_RECEIVED ones', () => {
    expect(canOrder(officer, po('APPROVED'))).toBe(true);
    expect(canOrder(approver, po('APPROVED'))).toBe(false);
    expect(canOrder(officer, po('PENDING_APPROVAL'))).toBe(false);
    for (const status of ['ORDERED', 'PARTIALLY_RECEIVED']) {
      expect(canReceive(admin, po(status))).toBe(true);
      expect(canReceive(approver, po(status))).toBe(false);
    }
    expect(canReceive(officer, po('RECEIVED'))).toBe(false);
  });
});

describe('CLI-03 business-timezone dates', () => {
  it('today follows IST, not the browser clock date in UTC', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T19:00:00Z')); // 1 Dec 00:30 IST
    expect(todayIst()).toBe('2026-12-01');
    vi.setSystemTime(new Date('2026-11-30T18:29:59Z')); // 30 Nov 23:59:59 IST
    expect(todayIst()).toBe('2026-11-30');
  });

  it('calendar dates stored as UTC midnight never shift a day', () => {
    expect(formatCalendarDate('2026-12-25T00:00:00.000Z')).toMatch(/25 Dec 2026/);
    expect(formatCalendarDate(null)).toBe('—');
  });
});
