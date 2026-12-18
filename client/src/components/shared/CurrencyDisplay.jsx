import { cn } from 'cn';
import { formatPaise } from '@/lib/money';

export function CurrencyDisplay({ paise, className }) {
  return <span className={cn('tabular-nums', className)}>{formatPaise(paise)}</span>;
}
