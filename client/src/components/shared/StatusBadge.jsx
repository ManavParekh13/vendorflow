import { cn } from 'cn';

const STYLES = {
  DRAFT: 'bg-slate-100 text-slate-700',
  PENDING_APPROVAL: 'bg-amber-50 text-amber-800',
  APPROVED: 'bg-blue-50 text-blue-800',
  REJECTED: 'bg-red-50 text-red-800',
  ORDERED: 'bg-indigo-50 text-indigo-800',
  PARTIALLY_RECEIVED: 'bg-cyan-50 text-cyan-800',
  RECEIVED: 'bg-emerald-50 text-emerald-800',
  CANCELLED: 'bg-slate-100 text-slate-500',
  ACTIVE: 'bg-emerald-50 text-emerald-800',
  ARCHIVED: 'bg-slate-100 text-slate-500',
  PENDING: 'bg-amber-50 text-amber-800',
  DEACTIVATED: 'bg-red-50 text-red-800',
};

export const statusLabel = (status) =>
  status.charAt(0) + status.slice(1).toLowerCase().replaceAll('_', ' ');

export function StatusBadge({ status, className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        STYLES[status] ?? 'bg-slate-100 text-slate-700',
        className,
      )}
    >
      {statusLabel(status)}
    </span>
  );
}
