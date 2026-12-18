export const APPROVAL_THRESHOLD_PAISE = 5_000_000;

export const PO_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'ORDERED',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'CANCELLED',
];

export const ROLES = ['ADMIN', 'PROCUREMENT_OFFICER', 'APPROVER'];

// The API caps list pages at 100 rows.
export const MAX_LIMIT = 100;
