import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { DataTable } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { useList } from '@/hooks/useList';
import { formatBps } from '@/lib/money';
import { ProductState } from './ProductState';

export const productColumns = [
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
    key: 'price',
    header: 'Unit price',
    className: 'text-right',
    cell: (p) => <CurrencyDisplay paise={p.unitPricePaise} />,
  },
  {
    key: 'tax',
    header: 'Tax',
    className: 'hidden sm:table-cell text-right',
    cell: (p) => formatBps(p.taxRateBps),
  },
  {
    key: 'stock',
    header: 'Stock',
    className: 'text-right tabular-nums',
    cell: (p) => `${p.stockQuantity.toLocaleString('en-IN')} ${p.unit}`,
  },
  { key: 'state', header: 'Status', cell: (p) => <ProductState product={p} /> },
];

/** Product list with fixed filters (for example one vendor's products). */
export function ProductTable({ fixedFilters, columns = productColumns }) {
  const { query, setPage } = useList('/products', { ...fixedFilters, sort: 'name' });
  return (
    <DataTable
      label="Products"
      columns={columns}
      rows={query.data?.items}
      isLoading={query.isPending}
      error={query.error}
      onRetry={query.refetch}
      pagination={query.data}
      onPageChange={setPage}
      empty={<EmptyState title="No products" />}
    />
  );
}
