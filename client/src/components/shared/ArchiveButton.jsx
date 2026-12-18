import { useState } from 'react';
import { Archive, ArchiveRestore } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApiMutation } from '@/hooks/useApiMutation';
import { api } from '@/lib/api';
import { ConfirmDialog } from './ConfirmDialog';

/** Archive or restore a vendor or product, after confirmation. */
export function ArchiveButton({ path, archived, name, invalidate, archiveHint }) {
  const [open, setOpen] = useState(false);
  const action = archived ? 'restore' : 'archive';
  const mutation = useApiMutation({
    mutationFn: () => api.patch(`${path}/${action}`),
    invalidate,
    success: archived ? `${name} restored` : `${name} archived`,
    onSuccess: () => setOpen(false),
  });
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {archived ? <ArchiveRestore aria-hidden="true" /> : <Archive aria-hidden="true" />}
        {archived ? 'Restore' : 'Archive'}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={archived ? `Restore ${name}?` : `Archive ${name}?`}
        description={archived ? 'It becomes available for new purchase orders again.' : archiveHint}
        confirmLabel={archived ? 'Restore' : 'Archive'}
        destructive={!archived}
        pending={mutation.isPending}
        onConfirm={() => mutation.mutate()}
      />
    </>
  );
}
