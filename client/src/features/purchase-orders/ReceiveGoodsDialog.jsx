import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { FormAlert } from '@/components/forms/FormAlert';
import { useApiMutation } from '@/hooks/useApiMutation';
import { api, apiError, unwrap } from '@/lib/api';

const newKey = () => crypto.randomUUID();
const QTY = /^\d{1,7}$/;

/**
 * D-07: the idempotency key is created when the dialog opens and reused for every retry of the
 * unchanged submission. If the result was uncertain (no response) and the user then edits the
 * lines, the PO is refetched first to see whether the receipt landed, and a new key is used.
 */
function ReceiveForm({ po, onDone }) {
  const queryClient = useQueryClient();
  const [key, setKey] = useState(newKey);
  const [uncertain, setUncertain] = useState(false);
  const [qty, setQty] = useState(() =>
    Object.fromEntries(po.items.map((i) => [String(i.productId), ''])),
  );

  const lines = po.items
    .map((i) => ({
      item: i,
      id: String(i.productId),
      remaining: i.orderedQuantity - i.receivedQuantity,
      value: qty[String(i.productId)],
    }))
    .filter((l) => l.remaining > 0);
  const invalid = lines.find(
    (l) => l.value !== '' && (!QTY.test(l.value) || Number(l.value) > l.remaining),
  );
  const chosen = lines.filter((l) => QTY.test(l.value) && Number(l.value) > 0);

  const receive = useApiMutation({
    mutationFn: () =>
      unwrap(
        api.post(`/purchase-orders/${po._id}/receive`, {
          idempotencyKey: key,
          lines: chosen.map((l) => ({ productId: l.id, quantity: Number(l.value) })),
        }),
      ),
    invalidate: [['purchase-order', po._id], ['/purchase-orders'], ['/products']],
    success: (r) => (r.replayed ? 'This receipt was already recorded' : 'Goods received'),
    onSuccess: onDone,
    toastErrors: false,
  });
  const error = receive.error && apiError(receive.error);

  const change = async (id, value) => {
    if (uncertain) {
      // The previous attempt may have been recorded: refresh before building a new receipt.
      setUncertain(false);
      setKey(newKey());
      receive.reset();
      await queryClient.invalidateQueries({ queryKey: ['purchase-order', po._id] });
      toast.info('Refreshed the order in case the previous receipt was recorded.');
    }
    setQty((q) => ({ ...q, [id]: value }));
  };

  const submit = () => receive.mutate(undefined, { onError: (e) => setUncertain(!e.response) });

  return (
    <>
      <div className="grid gap-3">
        {error && (
          <FormAlert>
            {error.message}
            {uncertain && ' You can retry safely: the same receipt will not be counted twice.'}
          </FormAlert>
        )}
        {lines.map((l) => (
          <div key={l.id} className="grid grid-cols-[1fr_7rem] items-center gap-3">
            <label htmlFor={`rcv-${l.id}`} className="text-sm">
              <span className="font-medium text-navy">{l.item.productName}</span>
              <span className="block text-xs text-muted-foreground">
                {l.remaining.toLocaleString('en-IN')} of{' '}
                {l.item.orderedQuantity.toLocaleString('en-IN')} {l.item.unit} still to receive
              </span>
            </label>
            <Input
              id={`rcv-${l.id}`}
              inputMode="numeric"
              placeholder="0"
              value={l.value}
              aria-invalid={l === invalid ? true : undefined}
              onChange={(e) => change(l.id, e.target.value.trim())}
            />
          </div>
        ))}
        {invalid && (
          <p className="text-xs text-error">
            Enter a whole number no larger than what is still to receive.
          </p>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" disabled={receive.isPending} onClick={onDone}>
          Close
        </Button>
        <Button
          disabled={receive.isPending || Boolean(invalid) || chosen.length === 0}
          onClick={submit}
        >
          {receive.isPending ? 'Recording…' : uncertain ? 'Retry receipt' : 'Record receipt'}
        </Button>
      </DialogFooter>
    </>
  );
}

export function ReceiveGoodsDialog({ open, onOpenChange, po }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Receive goods for {po.poNumber}</DialogTitle>
          <DialogDescription>
            Enter what arrived. Stock increases by these quantities.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted per opening, so each opening starts with a fresh idempotency key. */}
        {open && <ReceiveForm po={po} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
