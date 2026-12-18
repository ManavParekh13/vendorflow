import { PageHeader } from '@/components/shared/PageHeader';
import { PurchaseOrderList } from './PurchaseOrderList';

export function Component() {
  return (
    <>
      <PageHeader
        title="Approvals"
        description="Orders waiting for a decision, oldest first. Open one to approve or reject it."
      />
      <PurchaseOrderList
        fixedStatus="PENDING_APPROVAL"
        emptyTitle="Nothing waiting for approval"
        emptyMessage="Submitted purchase orders appear here."
      />
    </>
  );
}
