import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { statusLabel } from '@/components/shared/StatusBadge';
import { PO_STATUSES } from '@/lib/constants';
import { formatPaise } from '@/lib/money';

// One series each, so one brand color and no legend; text stays in text tokens.
const BAR = 'var(--primary)';
const AXIS = { fontSize: 12, fill: 'var(--muted-foreground)' };
const GRID = 'var(--border)';
const CURSOR = { fill: 'var(--muted)', opacity: 0.6 };

const monthLabel = (month) =>
  new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`),
  );

// Axis ticks only: whole rupees in compact form ("₹1.2L"); exact values are in the tooltip and table.
const compactRupees = (paise) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Number(BigInt(paise) / 100n));

function TooltipBox({ active, payload, render }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border bg-white px-3 py-2 text-sm shadow-md">
      {render(payload[0].payload)}
    </div>
  );
}

/** Data behind a chart, for screen readers and anyone who prefers numbers. */
function DataTableView({ caption, headers, rows }) {
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-muted-foreground hover:text-navy">
        Show as table
      </summary>
      <table className="mt-2 w-full text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b text-muted-foreground">
            {headers.map((h, i) => (
              <th key={h} className={i ? 'py-1 text-right font-medium' : 'py-1 font-medium'}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...rest]) => (
            <tr key={first} className="border-b last:border-0">
              <td className="py-1">{first}</td>
              {rest.map((v, i) => (
                <td key={i} className="py-1 text-right tabular-nums">
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export function StatusChart({ breakdown }) {
  const data = PO_STATUSES.map((s) => ({ label: statusLabel(s), count: breakdown[s] ?? 0 }));
  return (
    <>
      <div className="h-72" role="img" aria-label="Purchase orders by status (bar chart)">
        <ResponsiveContainer>
          <BarChart
            data={data}
            layout="vertical"
            margin={{ left: 8, right: 16 }}
            barCategoryGap={6}
          >
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis
              type="number"
              allowDecimals={false}
              tick={AXIS}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="label"
              width={128}
              tick={AXIS}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={CURSOR}
              content={
                <TooltipBox
                  render={(d) => (
                    <>
                      <p className="font-medium text-navy">{d.label}</p>
                      <p className="tabular-nums">
                        {d.count} purchase order{d.count === 1 ? '' : 's'}
                      </p>
                    </>
                  )}
                />
              }
            />
            <Bar
              isAnimationActive={false}
              dataKey="count"
              fill={BAR}
              radius={[0, 4, 4, 0]}
              maxBarSize={18}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTableView
        caption="Purchase orders by status"
        headers={['Status', 'Purchase orders']}
        rows={data.map((d) => [d.label, d.count])}
      />
    </>
  );
}

export function TrendChart({ months }) {
  const data = months.map((m) => ({ ...m, label: monthLabel(m.month) }));
  return (
    <>
      <div
        className="h-72"
        role="img"
        aria-label="Committed procurement value per month, last 6 months (column chart)"
      >
        <ResponsiveContainer>
          <BarChart data={data} margin={{ left: 8, right: 8 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis
              dataKey="label"
              interval={0}
              tickFormatter={(label) => label.split(' ')[0]}
              tick={AXIS}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tickFormatter={compactRupees}
              tick={AXIS}
              axisLine={false}
              tickLine={false}
              width={64}
            />
            <Tooltip
              cursor={CURSOR}
              content={
                <TooltipBox
                  render={(d) => (
                    <>
                      <p className="font-medium text-navy">{d.label}</p>
                      <p className="tabular-nums">{formatPaise(d.committedValuePaise)} committed</p>
                      <p className="text-muted-foreground tabular-nums">
                        {d.poCount} purchase order{d.poCount === 1 ? '' : 's'} approved
                      </p>
                    </>
                  )}
                />
              }
            />
            <Bar
              isAnimationActive={false}
              dataKey="committedValuePaise"
              fill={BAR}
              radius={[4, 4, 0, 0]}
              maxBarSize={40}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTableView
        caption="Committed procurement value per month"
        headers={['Month', 'Committed value', 'POs approved']}
        rows={data.map((d) => [d.label, formatPaise(d.committedValuePaise), d.poCount])}
      />
    </>
  );
}
