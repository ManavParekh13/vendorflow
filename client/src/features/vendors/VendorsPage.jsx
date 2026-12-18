import { useState } from 'react';
import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { SearchInput, Toolbar } from '@/components/shared/Toolbar';
import { useAuth } from '@/features/auth/AuthContext';
import { useList } from '@/hooks/useList';
import { isBuyer } from '@/lib/permissions';
import { VendorFormDialog } from './VendorFormDialog';

const columns = [
  {
    key: 'name',
    header: 'Vendor',
    cell: (v) => (
      <Link to={`/vendors/${v._id}`} className="font-medium text-primary hover:underline">
        {v.name}
      </Link>
    ),
  },
  { key: 'vendorCode', header: 'Code', className: 'font-mono text-xs' },
  { key: 'companyName', header: 'Company', className: 'hidden md:table-cell' },
  {
    key: 'category',
    header: 'Category',
    className: 'hidden lg:table-cell',
    cell: (v) => v.category ?? '—',
  },
  { key: 'email', header: 'Email', className: 'hidden lg:table-cell' },
  { key: 'status', header: 'Status', cell: (v) => <StatusBadge status={v.status} /> },
];

export function Component() {
  const { user } = useAuth();
  const { query, filters, setFilter, setPage } = useList('/vendors', {
    status: 'ACTIVE',
    sort: 'name',
  });
  const [creating, setCreating] = useState(false);

  return (
    <>
      <PageHeader
        title="Vendors"
        description="Suppliers you can raise purchase orders against."
        actions={
          isBuyer(user) && (
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" /> New vendor
            </Button>
          )
        }
      />
      <Toolbar>
        <SearchInput label="Search vendors" value={filters.q} onChange={(v) => setFilter('q', v)} />
        <FilterSelect
          label="Status"
          value={filters.status}
          onChange={(v) => setFilter('status', v)}
          options={[
            { value: 'ACTIVE', label: 'Active' },
            { value: 'ARCHIVED', label: 'Archived' },
          ]}
          allLabel="All statuses"
        />
      </Toolbar>
      <DataTable
        label="Vendors"
        columns={columns}
        rows={query.data?.items}
        isLoading={query.isPending}
        error={query.error}
        onRetry={query.refetch}
        pagination={query.data}
        onPageChange={setPage}
        empty={<EmptyState title="No vendors found" message="Try another search or status." />}
      />
      <VendorFormDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
