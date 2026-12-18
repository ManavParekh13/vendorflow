import { cn } from 'cn';

export function FormAlert({ tone = 'error', children }) {
  if (!children) return null;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-md border px-3 py-2 text-sm',
        tone === 'error' && 'border-red-200 bg-red-50 text-red-800',
        tone === 'success' && 'border-emerald-200 bg-emerald-50 text-emerald-800',
        tone === 'info' && 'border-blue-200 bg-blue-50 text-blue-800',
      )}
    >
      {children}
    </div>
  );
}
