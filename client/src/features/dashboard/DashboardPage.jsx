import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { ROLE_LABELS } from '@/components/layout/nav';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ActivityFeed } from '@/features/activity/ActivityFeed';
import { useAuth } from '@/features/auth/AuthContext';
import { api, apiError, unwrap } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { StatusChart, TrendChart } from './charts';

const useDashboard = (path) =>
  useQuery({ queryKey: ['dashboard', path], queryFn: () => unwrap(api.get(path)) });

function Kpi({ label, value, hint, to }) {
  const body = (
    <Card className="h-full gap-1 py-4 transition-colors hover:border-primary/40">
      <CardContent className="grid gap-1 px-4">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-2xl font-semibold tracking-tight text-navy tabular-nums">{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
  return to ? (
    <Link to={to} className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring">
      {body}
    </Link>
  ) : (
    body
  );
}

function Section({ title, description, children, action }) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
      {action && <div className="px-6">{action}</div>}
    </Card>
  );
}

function RecentOrders({ orders }) {
  if (!orders.length) return <EmptyState title="No purchase orders yet" />;
  return (
    <ul className="divide-y">
      {orders.map((po) => (
        <li key={po._id} className="grid gap-0.5 py-2 text-sm">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link
              to={`/purchase-orders/${po._id}`}
              className="font-mono font-medium text-primary hover:underline"
            >
              {po.poNumber}
            </Link>
            <StatusBadge status={po.status} />
            <CurrencyDisplay paise={po.totalPaise} className="ml-auto font-medium text-navy" />
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {po.vendorId?.name} · {formatDateTime(po.createdAt)}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function Component() {
  const { user } = useAuth();
  const summary = useDashboard('/dashboard/summary');
  const trends = useDashboard('/dashboard/procurement-trends');
  const header = (
    <PageHeader
      title={`Welcome, ${user.name}`}
      description={`Signed in as ${ROLE_LABELS[user.role]}. Figures come straight from the database.`}
    />
  );

  if (summary.error) {
    return (
      <>
        {header}
        <Card>
          <ErrorState
            title="The dashboard could not load"
            message={apiError(summary.error).message}
            onRetry={() => Promise.all([summary.refetch(), trends.refetch()])}
          />
        </Card>
      </>
    );
  }

  const s = summary.data;
  const kpis = s && [
    { label: 'Active vendors', value: s.activeVendors, to: '/vendors' },
    { label: 'Orderable products', value: s.orderableProducts, to: '/products' },
    {
      label: 'Low-stock products',
      value: s.lowStockCount,
      hint: 'At or below reorder level',
      to: '/inventory',
    },
    { label: 'Pending approvals', value: s.pendingApprovals, to: '/approvals' },
    {
      label: 'Committed procurement value',
      value: <CurrencyDisplay paise={s.committedValuePaise} />,
      hint: 'Approved, ordered or received POs, incl. tax',
    },
    {
      label: 'Received goods value',
      value: <CurrencyDisplay paise={s.receivedValuePaise} />,
      hint: 'Value of goods received so far, incl. tax',
    },
  ];
  const hasOrders = s && Object.values(s.statusBreakdown).some(Boolean);
  const hasTrend = trends.data?.some((m) => m.poCount > 0);

  return (
    <>
      {header}
      <section aria-label="Key figures" className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {kpis
          ? kpis.map((k) => <Kpi key={k.label} {...k} />)
          : Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
      </section>
      <p className="mt-2 text-xs text-muted-foreground">
        Values are procurement commitments and goods received, not payments.
      </p>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Section title="Purchase orders by status">
          {!s ? (
            <Skeleton className="h-72" />
          ) : hasOrders ? (
            <StatusChart breakdown={s.statusBreakdown} />
          ) : (
            <EmptyState title="No purchase orders yet" />
          )}
        </Section>
        <Section
          title="Committed procurement value"
          description="By month of approval (IST), last 6 months"
        >
          {trends.error ? (
            <ErrorState
              title="Trends could not load"
              message={apiError(trends.error).message}
              onRetry={trends.refetch}
            />
          ) : !trends.data ? (
            <Skeleton className="h-72" />
          ) : hasTrend ? (
            <TrendChart months={trends.data} />
          ) : (
            <EmptyState
              title="Nothing approved in the last 6 months"
              message="Approved purchase orders appear here by month."
            />
          )}
        </Section>
        <Section
          title="Recent purchase orders"
          action={
            <Link to="/purchase-orders" className="text-sm text-primary hover:underline">
              All purchase orders
            </Link>
          }
        >
          {s ? <RecentOrders orders={s.recentPurchaseOrders} /> : <Skeleton className="h-40" />}
        </Section>
        <Section
          title="Recent activity"
          action={
            <Link to="/activity" className="text-sm text-primary hover:underline">
              Full activity log
            </Link>
          }
        >
          {!s ? (
            <Skeleton className="h-40" />
          ) : s.recentActivity.length ? (
            <ActivityFeed logs={s.recentActivity} />
          ) : (
            <EmptyState title="No activity yet" />
          )}
        </Section>
      </div>
    </>
  );
}
