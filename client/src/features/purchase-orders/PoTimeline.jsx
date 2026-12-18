import { formatDateTime } from '@/lib/format';

// Built from what the purchase order stores. Submission time is not stored on the order.
function events(po) {
  const list = [{ at: po.createdAt, label: 'Draft created', by: po.createdBy }];
  if (po.approvedAt) list.push({ at: po.approvedAt, label: 'Approved', by: po.approvedBy });
  if (po.rejectedAt) {
    list.push({
      at: po.rejectedAt,
      label: 'Rejected',
      by: po.rejectedBy,
      detail: po.rejectionReason,
    });
  }
  if (po.orderedAt)
    list.push({ at: po.orderedAt, label: 'Order placed with vendor', by: po.orderedBy });
  for (const r of po.receipts ?? []) {
    const units = r.lines.reduce((sum, l) => sum + l.quantity, 0);
    list.push({
      at: r.receivedAt,
      label: r.statusAfter === 'RECEIVED' ? 'Final goods received' : 'Goods partly received',
      by: r.receivedBy,
      detail: `${units.toLocaleString('en-IN')} units over ${r.lines.length} line${r.lines.length > 1 ? 's' : ''}`,
    });
  }
  if (po.status === 'CANCELLED') list.push({ at: po.updatedAt, label: 'Cancelled' });
  return list.sort((a, b) => new Date(a.at) - new Date(b.at));
}

export function PoTimeline({ po }) {
  return (
    <ol className="relative grid gap-5 border-l border-border pl-5">
      {events(po).map((e, i) => (
        <li key={i} className="relative">
          <span
            className="absolute top-1.5 -left-[25px] size-2.5 rounded-full bg-primary ring-4 ring-white"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-navy">{e.label}</p>
          <p className="text-xs text-muted-foreground">
            {formatDateTime(e.at)}
            {e.by?.name && ` · ${e.by.name}`}
          </p>
          {e.detail && <p className="mt-1 text-sm text-slate-700">{e.detail}</p>}
        </li>
      ))}
    </ol>
  );
}
