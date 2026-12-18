import { statusLabel } from '@/components/shared/StatusBadge';

const SUBJECTS = { PO: 'Purchase order', USER: 'User', VENDOR: 'Vendor', PRODUCT: 'Product' };

// Every action the API records, for the filter (server validators stay the authority).
export const ACTIONS = [
  'PO_CREATED',
  'PO_UPDATED',
  'PO_SUBMITTED',
  'PO_CANCELLED',
  'PO_APPROVED',
  'PO_REJECTED',
  'PO_ORDERED',
  'PO_RECEIVED',
  'VENDOR_CREATED',
  'VENDOR_UPDATED',
  'VENDOR_ARCHIVED',
  'VENDOR_RESTORED',
  'PRODUCT_CREATED',
  'PRODUCT_UPDATED',
  'PRODUCT_ARCHIVED',
  'PRODUCT_RESTORED',
  'USER_CREATED',
  'USER_ROLE_CHANGED',
  'USER_STATUS_CHANGED',
];

/** "USER_ROLE_CHANGED" -> "User role changed". */
export const actionLabel = (action) => {
  const [head, ...rest] = action.split('_');
  return [SUBJECTS[head] ?? head, ...rest.map((w) => w.toLowerCase())].join(' ');
};

const LINKS = {
  PurchaseOrder: (id) => `/purchase-orders/${id}`,
  Vendor: (id) => `/vendors/${id}`,
};

/** What the entry is about, from its allowlisted metadata, and where to open it. */
export function describeActivity(log) {
  const m = log.metadata ?? {};
  const name = m.poNumber ?? m.vendorCode ?? m.sku ?? m.email ?? '';
  const change = [
    m.from && m.to && `${statusLabel(String(m.from))} → ${statusLabel(String(m.to))}`,
    m.reason && `Reason: ${m.reason}`,
  ]
    .filter(Boolean)
    .join(' · ');
  return { name, change, to: LINKS[log.entityType]?.(log.entityId) };
}
