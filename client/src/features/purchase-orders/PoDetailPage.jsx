import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Ban, Check, PackageCheck, Pencil, Send, ShoppingCart, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { DetailList } from '@/components/shared/DetailList';
import { ErrorState } from '@/components/shared/ErrorState';
import { PageLoader } from '@/components/shared/LoadingSkeleton';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { useAuth } from '@/features/auth/AuthContext';
import { useApiMutation } from '@/hooks/useApiMutation';
import { api, apiError, unwrap } from '@/lib/api';
import { formatCalendarDate, formatDateTime } from '@/lib/format';
import { formatBps } from '@/lib/money';
import { canEditDraft, canOrder, canReceive, decisionBlocker } from '@/lib/permissions';
import { PoTimeline } from './PoTimeline';
import { ReceiveGoodsDialog } from './ReceiveGoodsDialog';
import { RejectDialog } from './RejectDialog';

// One entry per simple POST action; each needs a confirmation.
const ACTIONS = {
  submit: {
    label: 'Submit for approval',
    icon: Send,
    title: 'Submit for approval?',
    done: 'Submitted for approval',
    text: 'The draft can no longer be edited after this.',
  },
  cancel: {
    label: 'Cancel draft',
    icon: Ban,
    title: 'Cancel this draft?',
    done: 'Draft cancelled',
    text: 'A cancelled order cannot be reopened.',
    destructive: true,
  },
  approve: {
    label: 'Approve',
    icon: Check,
    title: 'Approve this purchase order?',
    done: 'Purchase order approved',
    text: 'It can then be placed with the vendor.',
  },
  order: {
    label: 'Place order',
    icon: ShoppingCart,
    title: 'Place this order with the vendor?',
    done: 'Order placed',
    text: 'Goods can be received once the order is placed.',
  },
};

function ActionLabel({ action }) {
  const { icon: Icon, label } = ACTIONS[action];
  return (
    <>
      <Icon aria-hidden="true" /> {label}
    </>
  );
}

function Totals({ po }) {
  return (
    <dl className="grid gap-1 text-sm">
      <div className="flex justify-between">
        <dt>Subtotal</dt>
        <dd>
          <CurrencyDisplay paise={po.subtotalPaise} />
        </dd>
      </div>
      <div className="flex justify-between">
        <dt>Tax</dt>
        <dd>
          <CurrencyDisplay paise={po.taxPaise} />
        </dd>
      </div>
      <div className="flex justify-between border-t pt-2 text-base font-semibold text-navy">
        <dt>Total</dt>
        <dd>
          <CurrencyDisplay paise={po.totalPaise} />
        </dd>
      </div>
    </dl>
  );
}

function Lines({ po }) {
  return (
    <div className="rounded-lg border bg-card">
      <Table aria-label="Order lines">
        <TableHeader>
          <TableRow>
            <TableHead>Product</TableHead>
            <TableHead className="hidden text-right md:table-cell">Unit price</TableHead>
            <TableHead className="hidden text-right sm:table-cell">Tax</TableHead>
            <TableHead className="text-right">Ordered</TableHead>
            <TableHead className="text-right">Received</TableHead>
            <TableHead className="text-right">Remaining</TableHead>
            <TableHead className="text-right">Line total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {po.items.map((i) => {
            const remaining = i.orderedQuantity - i.receivedQuantity;
            return (
              <TableRow key={String(i.productId)}>
                <TableCell>
                  <span className="font-medium text-navy">{i.productName}</span>
                  <span className="block font-mono text-xs text-muted-foreground">{i.sku}</span>
                </TableCell>
                <TableCell className="hidden text-right md:table-cell">
                  <CurrencyDisplay paise={i.unitPricePaise} />
                </TableCell>
                <TableCell className="hidden text-right sm:table-cell">
                  {formatBps(i.taxRateBps)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {i.orderedQuantity.toLocaleString('en-IN')}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {i.receivedQuantity.toLocaleString('en-IN')}
                </TableCell>
                <TableCell
                  className={`text-right tabular-nums ${remaining > 0 ? 'font-semibold text-warning' : 'text-success'}`}
                >
                  {remaining.toLocaleString('en-IN')}
                </TableCell>
                <TableCell className="text-right">
                  <CurrencyDisplay paise={i.lineTotalPaise} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export function Component() {
  const { id } = useParams();
  const { user } = useAuth();
  const [confirming, setConfirming] = useState(null);
  const [rejecting, setRejecting] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const query = useQuery({
    queryKey: ['purchase-order', id],
    queryFn: () => unwrap(api.get(`/purchase-orders/${id}`)),
  });

  const invalidate = [['purchase-order', id], ['/purchase-orders'], ['/products']];
  const act = useApiMutation({
    mutationFn: ({ action, body }) => api.post(`/purchase-orders/${id}/${action}`, body),
    invalidate,
    onSuccess: () => {
      setConfirming(null);
      setRejecting(false);
    },
  });

  if (query.isPending) return <PageLoader />;
  if (query.error)
    return <ErrorState message={apiError(query.error).message} onRetry={query.refetch} />;
  const po = query.data;

  const blocker = decisionBlocker(user, po);
  const available = {
    edit: canEditDraft(user, po),
    submit: canEditDraft(user, po),
    cancel: canEditDraft(user, po),
    approve: !blocker,
    reject: !blocker,
    order: canOrder(user, po),
    receive: canReceive(user, po),
  };
  const run = (action, body) =>
    act.mutate(
      { action, body },
      {
        onSuccess: () =>
          toast.success(action === 'reject' ? 'Purchase order rejected' : ACTIONS[action].done),
      },
    );
  const pending = act.isPending;
  const current = confirming && ACTIONS[confirming];

  return (
    <>
      <PageHeader
        title={<span className="font-mono">{po.poNumber}</span>}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={po.status} />
            <span>
              for{' '}
              <Link to={`/vendors/${po.vendorId}`} className="text-primary hover:underline">
                {po.vendor?.name}
              </Link>
            </span>
          </span>
        }
        actions={
          <>
            {available.edit && (
              <Button variant="outline" asChild>
                <Link to={`/purchase-orders/${id}/edit`}>
                  <Pencil aria-hidden="true" /> Edit
                </Link>
              </Button>
            )}
            {['submit', 'approve', 'order'].map(
              (a) =>
                available[a] && (
                  <Button key={a} disabled={pending} onClick={() => setConfirming(a)}>
                    <ActionLabel action={a} />
                  </Button>
                ),
            )}
            {available.reject && (
              <Button variant="outline" disabled={pending} onClick={() => setRejecting(true)}>
                <X aria-hidden="true" /> Reject
              </Button>
            )}
            {available.receive && (
              <Button onClick={() => setReceiving(true)}>
                <PackageCheck aria-hidden="true" /> Receive goods
              </Button>
            )}
            {available.cancel && (
              <Button variant="ghost" disabled={pending} onClick={() => setConfirming('cancel')}>
                <Ban aria-hidden="true" /> Cancel draft
              </Button>
            )}
          </>
        }
      />
      {po.status === 'PENDING_APPROVAL' && blocker && (
        <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {blocker}
        </p>
      )}
      {po.status === 'REJECTED' && (
        <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          Rejected: {po.rejectionReason}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <DetailList
                items={[
                  ['Raised by', po.createdBy?.name],
                  ['Created', formatDateTime(po.createdAt)],
                  ['Expected delivery', formatCalendarDate(po.expectedDeliveryDate)],
                  ['Notes', po.notes],
                ]}
              />
            </CardContent>
          </Card>
          <section aria-labelledby="po-lines">
            <h2 id="po-lines" className="mb-3 text-lg font-semibold text-navy">
              Lines
            </h2>
            <Lines po={po} />
          </section>
        </div>
        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Totals</CardTitle>
            </CardHeader>
            <CardContent>
              <Totals po={po} />
              <p className="mt-3 text-xs text-muted-foreground">
                Calculated and stored by the server when the draft was saved.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <PoTimeline po={po} />
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(current)}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={current?.title}
        description={current?.text}
        confirmLabel={current?.label}
        destructive={current?.destructive}
        pending={pending}
        onConfirm={() => run(confirming)}
      />
      <RejectDialog
        open={rejecting}
        onOpenChange={setRejecting}
        pending={pending}
        onReject={(reason) => run('reject', { reason })}
      />
      <ReceiveGoodsDialog open={receiving} onOpenChange={setReceiving} po={po} />
    </>
  );
}
