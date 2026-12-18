/** items: [[label, value]] rendered as an accessible description list. */
export function DetailList({ items }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-medium wrap-anywhere text-navy">{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
