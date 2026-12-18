import { Link } from 'react-router';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { DataTable } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { StatusBadge, statusLabel } from '@/components/shared/StatusBadge';
import { SearchInput, Toolbar } from '@/components/shared/Toolbar';
import { useList, useOptions } from '@/hooks/useList';
import { PO_STATUSES } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';

const columns = [
  {
    key: 'poNumber',
    header: 'PO number',
    cell: (po) => (
      <Link
        to={`/purchase-orders/${po._id}`}
        className="font-mono text-sm font-medium text-primary hover:underline"
      >
        {po.poNumber}
      </Link>
    ),
  },
  { key: 'vendor', header: 'Vendor', cell: (po) => po.vendorId?.name ?? '—' },
  { key: 'status', header: 'Status', cell: (po) => <StatusBadge status={po.status} /> },
  {
    key: 'total',
    header: 'Total',
    className: 'text-right',
    cell: (po) => <CurrencyDisplay paise={po.totalPaise} />,
  },
  {
    key: 'createdBy',
    header: 'Raised by',
    className: 'hidden lg:table-cell',
    cell: (po) => po.createdBy?.name ?? '—',
  },
  {
    key: 'createdAt',
    header: 'Created',
    className: 'hidden md:table-cell',
    cell: (po) => formatDateTime(po.createdAt),
  },
];

/** The purchase order list; `fixedStatus` turns it into a queue (for example approvals). */
export function PurchaseOrderList({
  fixedStatus,
  emptyTitle = 'No purchase orders found',
  emptyMessage,
}) {
  const { query, filters, setFilter, setPage } = useList('/purchase-orders', {
    status: fixedStatus ?? '',
    sort: fixedStatus ? 'createdAt' : '-createdAt',
  });
  const vendors = useOptions('/vendors', { sort: 'name' });

  return (
    <>
      <Toolbar>
        <SearchInput
          label="Search PO number"
          value={filters.q}
          onChange={(v) => setFilter('q', v)}
        />
        {!fixedStatus && (
          <FilterSelect
            label="Status"
            value={filters.status}
            onChange={(v) => setFilter('status', v)}
            allLabel="All statuses"
            options={PO_STATUSES.map((s) => ({ value: s, label: statusLabel(s) }))}
          />
        )}
        <FilterSelect
          label="Vendor"
          value={filters.vendorId}
          onChange={(v) => setFilter('vendorId', v)}
          allLabel="All vendors"
          options={(vendors.data ?? []).map((v) => ({ value: v._id, label: v.name }))}
        />
      </Toolbar>
      <DataTable
        label="Purchase orders"
        columns={columns}
        rows={query.data?.items}
        isLoading={query.isPending}
        error={query.error}
        onRetry={query.refetch}
        pagination={query.data}
        onPageChange={setPage}
        empty={<EmptyState title={emptyTitle} message={emptyMessage} />}
      />
    </>
  );
}
