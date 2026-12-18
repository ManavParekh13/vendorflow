import { describe, it, expect } from 'vitest';
import { actionLabel, describeActivity } from './activity';

describe('activity labels', () => {
  it('turns action codes into sentences', () => {
    expect(actionLabel('PO_CREATED')).toBe('Purchase order created');
    expect(actionLabel('USER_ROLE_CHANGED')).toBe('User role changed');
  });

  it('describes an entry from its metadata only', () => {
    const id = '0123456789abcdef01234567';
    expect(
      describeActivity({
        entityType: 'PurchaseOrder',
        entityId: id,
        metadata: {
          poNumber: 'PO-2026-000001',
          from: 'PENDING_APPROVAL',
          to: 'REJECTED',
          reason: 'Too costly',
        },
      }),
    ).toEqual({
      name: 'PO-2026-000001',
      change: 'Pending approval → Rejected · Reason: Too costly',
      to: `/purchase-orders/${id}`,
    });
    expect(describeActivity({ entityType: 'User', entityId: id, metadata: {} })).toEqual({
      name: '',
      change: '',
      to: undefined,
    });
  });
});
