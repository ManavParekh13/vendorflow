import { conflict } from '../utils/errors.js';

// The single transition table (BUSINESS_RULES.md §2). Receive's target is derived from quantities.
export const TRANSITIONS = {
  edit: { from: ['DRAFT'], to: 'DRAFT' },
  submit: { from: ['DRAFT'], to: 'PENDING_APPROVAL' },
  cancel: { from: ['DRAFT'], to: 'CANCELLED' },
  approve: { from: ['PENDING_APPROVAL'], to: 'APPROVED' },
  reject: { from: ['PENDING_APPROVAL'], to: 'REJECTED' },
  order: { from: ['APPROVED'], to: 'ORDERED' },
  receive: { from: ['ORDERED', 'PARTIALLY_RECEIVED'], to: null },
};

export const canTransition = (status, action) =>
  Boolean(TRANSITIONS[action]?.from.includes(status));

export function assertTransition(status, action) {
  if (!canTransition(status, action)) {
    throw conflict('INVALID_TRANSITION', `Cannot ${action} a purchase order that is ${status}`);
  }
}

export const receivedStatus = (items) =>
  items.every((i) => i.receivedQuantity === i.orderedQuantity) ? 'RECEIVED' : 'PARTIALLY_RECEIVED';

export const APPROVAL_THRESHOLD_PAISE = 5_000_000;
