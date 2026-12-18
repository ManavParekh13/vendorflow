import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/** options: [{ value, label }]. "ALL" stands for no filter (Radix forbids an empty value). */
export function FilterSelect({ id, label, value, onChange, options, allLabel = 'All', className }) {
  return (
    <Select value={value || 'ALL'} onValueChange={onChange}>
      {/* With an id, a visible <Label htmlFor> names the control; otherwise aria-label does. */}
      <SelectTrigger
        id={id}
        aria-label={id ? undefined : label}
        className={className ?? 'w-full sm:w-48'}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {allLabel && <SelectItem value="ALL">{allLabel}</SelectItem>}
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
