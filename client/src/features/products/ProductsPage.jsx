import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Pencil, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ArchiveButton } from '@/components/shared/ArchiveButton';
import { DataTable } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchInput, Toolbar } from '@/components/shared/Toolbar';
import { useAuth } from '@/features/auth/AuthContext';
import { useList, useOptions } from '@/hooks/useList';
import { isBuyer } from '@/lib/permissions';
import { ProductFormDialog } from './ProductFormDialog';
import { productColumns } from './ProductTable';

export function Component() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const { query, filters, setFilter, setPage } = useList('/products', {
    vendorId: params.get('vendorId') ?? '',
    isActive: 'true',
    sort: 'name',
  });
  const vendors = useOptions('/vendors', { sort: 'name' });
  const [editing, setEditing] = useState(null); // null, 'new' or a product

  const columns = isBuyer(user)
    ? [
        ...productColumns,
        {
          key: 'actions',
          header: <span className="sr-only">Actions</span>,
          className: 'text-right',
          cell: (p) => (
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Edit ${p.name}`}
                onClick={() => setEditing(p)}
              >
                <Pencil aria-hidden="true" />
              </Button>
              <ArchiveButton
                path={`/products/${p._id}`}
                archived={!p.isActive}
                name={p.name}
                invalidate={[['/products']]}
                archiveHint="It can no longer be added to purchase orders. Its stock stays visible."
              />
            </div>
          ),
        },
      ]
    : productColumns;

  return (
    <>
      <PageHeader
        title="Products"
        description="Catalogue items, prices and tax rates. Prices are copied into each purchase order."
        actions={
          isBuyer(user) && (
            <Button onClick={() => setEditing('new')}>
              <Plus aria-hidden="true" /> New product
            </Button>
          )
        }
      />
      <Toolbar>
        <SearchInput
          label="Search name or SKU"
          value={filters.q}
          onChange={(v) => setFilter('q', v)}
        />
        <FilterSelect
          label="Vendor"
          value={filters.vendorId}
          onChange={(v) => setFilter('vendorId', v)}
          allLabel="All vendors"
          options={(vendors.data ?? []).map((v) => ({ value: v._id, label: v.name }))}
        />
        <FilterSelect
          label="Status"
          value={filters.isActive}
          onChange={(v) => setFilter('isActive', v)}
          allLabel="All statuses"
          options={[
            { value: 'true', label: 'Active' },
            { value: 'false', label: 'Archived' },
          ]}
        />
      </Toolbar>
      <DataTable
        label="Products"
        columns={columns}
        rows={query.data?.items}
        isLoading={query.isPending}
        error={query.error}
        onRetry={query.refetch}
        pagination={query.data}
        onPageChange={setPage}
        empty={<EmptyState title="No products found" message="Try another search or filter." />}
      />
      <ProductFormDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        product={editing === 'new' ? undefined : editing}
        defaultVendorId={filters.vendorId}
      />
    </>
  );
}
