// UI convenience only: the API enforces every rule (BUSINESS_RULES.md §4, D-03).
import { APPROVAL_THRESHOLD_PAISE } from './constants';

const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);

export const isBuyer = (user) => ['ADMIN', 'PROCUREMENT_OFFICER'].includes(user.role);

export const canEditDraft = (user, po) =>
  po.status === 'DRAFT' && isBuyer(user) && (user.role === 'ADMIN' || sameId(po.createdBy, user));

export function decisionBlocker(user, po) {
  if (po.status !== 'PENDING_APPROVAL') return 'not pending';
  if (sameId(po.createdBy, user)) return 'You cannot approve or reject your own purchase order.';
  if (user.role === 'PROCUREMENT_OFFICER' && po.totalPaise >= APPROVAL_THRESHOLD_PAISE) {
    return 'Orders of ₹50,000 or more need an approver or admin.';
  }
  return null;
}

export const canOrder = (user, po) => po.status === 'APPROVED' && isBuyer(user);

export const canReceive = (user, po) =>
  ['ORDERED', 'PARTIALLY_RECEIVED'].includes(po.status) && isBuyer(user);
