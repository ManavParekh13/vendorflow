import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/shared/PageHeader';
import { useAuth } from '@/features/auth/AuthContext';
import { isBuyer } from '@/lib/permissions';
import { PurchaseOrderList } from './PurchaseOrderList';

export function Component() {
  const { user } = useAuth();
  return (
    <>
      <PageHeader
        title="Purchase orders"
        description="Every order from draft to receipt."
        actions={
          isBuyer(user) && (
            <Button asChild>
              <Link to="/purchase-orders/new">
                <Plus aria-hidden="true" /> New purchase order
              </Link>
            </Button>
          )
        }
      />
      <PurchaseOrderList />
    </>
  );
}
