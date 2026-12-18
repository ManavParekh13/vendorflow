// Orderable = product active and vendor active (CR-21); stock is shown either way.
export function ProductState({ product: p }) {
  const [label, tone] = !p.isActive
    ? ['Archived', 'bg-slate-100 text-slate-500']
    : !p.orderable
      ? ['Vendor archived', 'bg-slate-100 text-slate-500']
      : p.lowStock
        ? ['Low stock', 'bg-amber-50 text-amber-800']
        : ['Orderable', 'bg-emerald-50 text-emerald-800'];
  return (
    <span
      className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${tone}`}
    >
      {label}
    </span>
  );
}
