import { Link } from 'react-router';
import { ROLE_LABELS } from '@/components/layout/nav';
import { DataTable } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { PageHeader } from '@/components/shared/PageHeader';
import { Toolbar } from '@/components/shared/Toolbar';
import { useList } from '@/hooks/useList';
import { formatDateTime } from '@/lib/format';
import { ACTIONS, actionLabel, describeActivity } from './activity';

const ENTITY_TYPES = [
  { value: 'PurchaseOrder', label: 'Purchase orders' },
  { value: 'Vendor', label: 'Vendors' },
  { value: 'Product', label: 'Products' },
  { value: 'User', label: 'Users' },
];

const columns = [
  {
    key: 'createdAt',
    header: 'When',
    className: 'whitespace-nowrap',
    cell: (log) => formatDateTime(log.createdAt),
  },
  { key: 'action', header: 'Action', cell: (log) => actionLabel(log.action) },
  {
    key: 'subject',
    header: 'Record',
    cell: (log) => {
      const { name, change, to } = describeActivity(log);
      return (
        <div className="grid gap-0.5">
          {name &&
            (to ? (
              <Link to={to} className="font-mono text-sm text-primary hover:underline">
                {name}
              </Link>
            ) : (
              <span className="font-mono text-sm">{name}</span>
            ))}
          {change && (
            <span className="max-w-xs text-xs wrap-anywhere text-muted-foreground">{change}</span>
          )}
        </div>
      );
    },
  },
  {
    key: 'actor',
    header: 'By',
    className: 'hidden md:table-cell',
    cell: (log) => (
      <div className="grid">
        <span>{log.actorId?.name ?? 'Unknown user'}</span>
        <span className="text-xs text-muted-foreground">{ROLE_LABELS[log.actorId?.role]}</span>
      </div>
    ),
  },
];

// Read-only audit view (D-20): entries are never edited or deleted.
export function Component() {
  const { query, filters, setFilter, setPage } = useList('/activity-logs', {
    entityType: '',
    action: '',
  });
  return (
    <>
      <PageHeader title="Activity" description="Every recorded change, newest first. Read-only." />
      <Toolbar>
        <FilterSelect
          label="Record type"
          value={filters.entityType}
          onChange={(v) => setFilter('entityType', v)}
          options={ENTITY_TYPES}
          allLabel="All records"
        />
        <FilterSelect
          label="Action"
          value={filters.action}
          onChange={(v) => setFilter('action', v)}
          options={ACTIONS.map((a) => ({ value: a, label: actionLabel(a) }))}
          allLabel="All actions"
          className="w-full sm:w-60"
        />
      </Toolbar>
      <DataTable
        label="Activity log"
        columns={columns}
        rows={query.data?.items}
        isLoading={query.isPending}
        error={query.error}
        onRetry={query.refetch}
        empty={<EmptyState title="No activity found" message="Try another filter." />}
        pagination={query.data}
        onPageChange={setPage}
      />
    </>
  );
}
