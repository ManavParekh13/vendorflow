import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { LoadingSkeleton } from './LoadingSkeleton';
import { apiError } from '@/lib/api';

/**
 * columns: [{ key, header, cell?: (row) => node, className? }]
 * pagination: { page, limit, total } from the API, plus onPageChange.
 */
export function DataTable({
  columns,
  rows,
  rowKey = (row) => row._id,
  isLoading,
  error,
  onRetry,
  empty,
  pagination,
  onPageChange,
  label,
}) {
  let body;
  if (isLoading) body = <LoadingSkeleton />;
  else if (error) body = <ErrorState message={apiError(error).message} onRetry={onRetry} />;
  else if (!rows?.length) body = empty ?? <EmptyState />;

  const pages = pagination ? Math.max(1, Math.ceil(pagination.total / pagination.limit)) : 1;

  return (
    <div className="rounded-lg border bg-card">
      {body ?? (
        <Table aria-label={label}>
          <TableHeader>
            <TableRow>
              {columns.map((c) => (
                <TableHead key={c.key} className={c.className}>
                  {c.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={rowKey(row)}>
                {columns.map((c) => (
                  <TableCell key={c.key} className={c.className}>
                    {c.cell ? c.cell(row) : row[c.key]}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {pagination && pagination.total > 0 && (
        <div className="flex items-center justify-between gap-2 border-t px-4 py-3 text-sm text-muted-foreground">
          <span>
            Page {pagination.page} of {pages} · {pagination.total} total
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1 || isLoading}
              onClick={() => onPageChange(pagination.page - 1)}
            >
              <ChevronLeft aria-hidden="true" /> Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pages || isLoading}
              onClick={() => onPageChange(pagination.page + 1)}
            >
              Next <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
