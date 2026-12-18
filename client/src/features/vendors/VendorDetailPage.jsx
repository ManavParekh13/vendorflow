import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArchiveButton } from '@/components/shared/ArchiveButton';
import { DetailList } from '@/components/shared/DetailList';
import { ErrorState } from '@/components/shared/ErrorState';
import { PageLoader } from '@/components/shared/LoadingSkeleton';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { useAuth } from '@/features/auth/AuthContext';
import { ProductTable } from '@/features/products/ProductTable';
import { api, apiError, unwrap } from '@/lib/api';
import { isBuyer } from '@/lib/permissions';
import { VendorFormDialog } from './VendorFormDialog';

export function Component() {
  const { id } = useParams();
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const vendor = useQuery({
    queryKey: ['vendor', id],
    queryFn: () => unwrap(api.get(`/vendors/${id}`)),
  });

  if (vendor.isPending) return <PageLoader />;
  if (vendor.error)
    return <ErrorState message={apiError(vendor.error).message} onRetry={vendor.refetch} />;
  const v = vendor.data;
  const a = v.address;

  return (
    <>
      <PageHeader
        title={v.name}
        description={
          <span className="flex items-center gap-2">
            <span className="font-mono">{v.vendorCode}</span> <StatusBadge status={v.status} />
          </span>
        }
        actions={
          isBuyer(user) && (
            <>
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil aria-hidden="true" /> Edit
              </Button>
              <ArchiveButton
                path={`/vendors/${id}`}
                archived={v.status === 'ARCHIVED'}
                name={v.name}
                invalidate={[['vendor', id], ['/vendors'], ['/products']]}
                archiveHint="New purchase orders cannot use this vendor. Existing orders can still be received."
              />
            </>
          )
        }
      />
      <div className="grid grid-cols-1 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <DetailList
              items={[
                ['Company', v.companyName],
                ['Category', v.category],
                ['Email', v.email],
                ['Phone', v.phone],
                [
                  'Address',
                  [a.line1, a.line2, a.city, a.state, a.postalCode, a.country]
                    .filter(Boolean)
                    .join(', '),
                ],
              ]}
            />
          </CardContent>
        </Card>
        <section aria-labelledby="vendor-products">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="vendor-products" className="text-lg font-semibold text-navy">
              Products
            </h2>
            <Link to={`/products?vendorId=${id}`} className="text-sm text-primary hover:underline">
              Manage products
            </Link>
          </div>
          <ProductTable fixedFilters={{ vendorId: id }} />
        </section>
      </div>
      <VendorFormDialog open={editing} onOpenChange={setEditing} vendor={v} />
    </>
  );
}
