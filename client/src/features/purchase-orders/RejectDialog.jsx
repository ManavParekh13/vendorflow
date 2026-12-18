import { useState } from 'react';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';

// BR-10: a reason of 3-500 characters is required; the server trims and re-checks it.
export function RejectDialog({ open, onOpenChange, pending, onReject }) {
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const trimmed = reason.trim();
  const error =
    trimmed.length < 3
      ? 'Give a reason of at least 3 characters.'
      : trimmed.length > 500
        ? 'Keep it under 500 characters.'
        : null;

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setReason('');
          setTouched(false);
        }
      }}
      title="Reject this purchase order?"
      description="The creator sees your reason. A rejected order cannot be reopened."
      confirmLabel="Reject"
      destructive
      pending={pending}
      onConfirm={() => {
        setTouched(true);
        if (!error) onReject(trimmed);
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="reject-reason">Reason</Label>
        <Textarea
          id="reject-reason"
          value={reason}
          maxLength={500}
          aria-invalid={touched && error ? true : undefined}
          aria-describedby="reject-reason-error"
          onChange={(e) => setReason(e.target.value)}
        />
        {touched && error && (
          <p id="reject-reason-error" className="text-xs text-error">
            {error}
          </p>
        )}
      </div>
    </ConfirmDialog>
  );
}
