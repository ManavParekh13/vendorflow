import { useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { DataTable } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchInput, Toolbar } from '@/components/shared/Toolbar';
import { useList } from '@/hooks/useList';
import { api, unwrap } from '@/lib/api';
import { ProductState } from './ProductState';

const columns = [
  { key: 'sku', header: 'SKU', className: 'font-mono text-xs' },
  {
    key: 'name',
    header: 'Product',
    cell: (p) => <span className="font-medium text-navy">{p.name}</span>,
  },
  {
    key: 'vendor',
    header: 'Vendor',
    className: 'hidden md:table-cell',
    cell: (p) => p.vendor?.name ?? '—',
  },
  {
    key: 'stock',
    header: 'In stock',
    className: 'text-right tabular-nums',
    cell: (p) => `${p.stockQuantity.toLocaleString('en-IN')} ${p.unit}`,
  },
  {
    key: 'reorder',
    header: 'Reorder at',
    className: 'hidden sm:table-cell text-right tabular-nums',
    cell: (p) => p.reorderLevel.toLocaleString('en-IN'),
  },
  { key: 'state', header: 'Status', cell: (p) => <ProductState product={p} /> },
];

function LowStockTable() {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ['/products/low-stock', page],
    queryFn: () => unwrap(api.get('/products/low-stock', { params: { page, limit: 20 } })),
    placeholderData: keepPreviousData,
  });
  return (
    <DataTable
      label="Low-stock products"
      columns={columns}
      rows={query.data?.items}
      isLoading={query.isPending}
      error={query.error}
      onRetry={query.refetch}
      pagination={query.data}
      onPageChange={setPage}
      empty={
        <EmptyState
          title="No low-stock items"
          message="Every orderable product is above its reorder level."
        />
      }
    />
  );
}

export function Component() {
  const [view, setView] = useState('ALL');
  const { query, filters, setFilter, setPage } = useList('/products', { sort: 'stockQuantity' });

  return (
    <>
      <PageHeader
        title="Inventory"
        description="Stock on hand for every product. Stock changes only when goods are received."
      />
      <Toolbar>
        <FilterSelect
          label="View"
          value={view}
          onChange={setView}
          allLabel="All products"
          options={[{ value: 'LOW', label: 'Low stock only' }]}
        />
        {view === 'ALL' && (
          <>
            <SearchInput
              label="Search name or SKU"
              value={filters.q}
              onChange={(v) => setFilter('q', v)}
            />
            <FilterSelect
              label="Orderable"
              value={filters.orderable}
              onChange={(v) => setFilter('orderable', v)}
              allLabel="Orderable or not"
              options={[
                { value: 'true', label: 'Orderable' },
                { value: 'false', label: 'Not orderable' },
              ]}
            />
          </>
        )}
      </Toolbar>
      {view === 'LOW' ? (
        <LowStockTable />
      ) : (
        <DataTable
          label="Inventory"
          columns={columns}
          rows={query.data?.items}
          isLoading={query.isPending}
          error={query.error}
          onRetry={query.refetch}
          pagination={query.data}
          onPageChange={setPage}
          empty={<EmptyState title="No products found" />}
        />
      )}
    </>
  );
}
