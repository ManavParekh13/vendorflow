import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FormAlert } from '@/components/forms/FormAlert';
import { FormField } from '@/components/forms/FormField';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { ErrorState } from '@/components/shared/ErrorState';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { PageLoader } from '@/components/shared/LoadingSkeleton';
import { PageHeader } from '@/components/shared/PageHeader';
import { useApiMutation } from '@/hooks/useApiMutation';
import { useOptions } from '@/hooks/useList';
import { api, apiError, unwrap } from '@/lib/api';
import { todayIst } from '@/lib/format';
import { estimateTotals, formatBps } from '@/lib/money';

const schema = z.object({
  vendorId: z.string().min(1, 'Choose a vendor'),
  items: z
    .array(
      z.object({
        productId: z.string().min(1, 'Choose a product'),
        quantity: z.string().regex(/^[1-9]\d{0,6}$/, 'Whole number from 1'),
      }),
    )
    .min(1, 'Add at least one product')
    .refine(
      (items) => new Set(items.map((i) => i.productId)).size === items.length,
      'Each product only once',
    ),
  expectedDeliveryDate: z.string(),
  notes: z.string().trim().max(1000, 'At most 1,000 characters'),
});

const toForm = (po) => ({
  vendorId: po ? String(po.vendorId) : '',
  items: po
    ? po.items.map((i) => ({ productId: String(i.productId), quantity: String(i.orderedQuantity) }))
    : [{ productId: '', quantity: '1' }],
  expectedDeliveryDate: po?.expectedDeliveryDate?.slice(0, 10) ?? '',
  notes: po?.notes ?? '',
});

function PoForm({ po }) {
  const navigate = useNavigate();
  const isEdit = Boolean(po);
  const { register, control, handleSubmit, formState, setValue } = useForm({
    resolver: zodResolver(schema),
    defaultValues: toForm(po),
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });
  const [vendorId, items] = useWatch({ control, name: ['vendorId', 'items'] });
  const errors = formState.errors;

  const vendors = useOptions('/vendors', { status: 'ACTIVE', sort: 'name' }, !isEdit);
  const products = useOptions(
    '/products',
    { vendorId, orderable: 'true', sort: 'name' },
    Boolean(vendorId),
  );
  const byId = new Map((products.data ?? []).map((p) => [p._id, p]));
  // An existing line whose product is no longer orderable keeps its snapshot name.
  const snapshot = new Map((po?.items ?? []).map((i) => [String(i.productId), i]));

  const priced = items.filter((i) => byId.has(i.productId) && /^[1-9]\d*$/.test(i.quantity));
  const estimate = estimateTotals(
    priced.map((i) => ({ ...byId.get(i.productId), quantity: Number(i.quantity) })),
  );

  const save = useApiMutation({
    mutationFn: (values) => {
      const body = {
        items: values.items.map((i) => ({
          productId: i.productId,
          orderedQuantity: Number(i.quantity),
        })),
      };
      if (isEdit) {
        return unwrap(
          api.patch(`/purchase-orders/${po._id}`, {
            ...body,
            version: po.version,
            expectedDeliveryDate: values.expectedDeliveryDate || null,
            notes: values.notes.trim() || null,
          }),
        );
      }
      return unwrap(
        api.post('/purchase-orders', {
          ...body,
          vendorId: values.vendorId,
          ...(values.expectedDeliveryDate
            ? { expectedDeliveryDate: values.expectedDeliveryDate }
            : {}),
          ...(values.notes.trim() ? { notes: values.notes.trim() } : {}),
        }),
      );
    },
    invalidate: [['/purchase-orders'], ['purchase-order']],
    success: (saved) => (isEdit ? 'Draft saved' : `Draft ${saved.poNumber} created`),
    onSuccess: (saved) => navigate(`/purchase-orders/${saved._id}`),
    toastErrors: false,
  });
  const saveError = save.error && apiError(save.error);
  // CR-17: the draft changed since it was loaded; saving again would overwrite that change.
  const stale = saveError?.code === 'STALE_VERSION';

  return (
    <form
      onSubmit={handleSubmit((v) => save.mutate(v))}
      noValidate
      className="grid grid-cols-1 gap-6"
    >
      {stale ? (
        <FormAlert>
          Someone else changed this draft after you opened it.{' '}
          <button
            type="button"
            className="font-medium underline"
            onClick={() => window.location.reload()}
          >
            Reload the latest version
          </button>{' '}
          and make your changes again.
        </FormAlert>
      ) : (
        <FormAlert>{saveError?.message}</FormAlert>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Order details</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="po-vendor">Vendor</Label>
            {isEdit ? (
              <Input id="po-vendor" disabled value={po.vendor?.name ?? ''} readOnly />
            ) : (
              <Controller
                control={control}
                name="vendorId"
                render={({ field }) => (
                  <FilterSelect
                    id="po-vendor"
                    label="Vendor"
                    value={field.value || undefined}
                    allLabel={null}
                    className="w-full"
                    onChange={(v) => {
                      field.onChange(v);
                      // Lines belong to one vendor: changing vendor starts the lines again.
                      setValue('items', [{ productId: '', quantity: '1' }]);
                    }}
                    options={(vendors.data ?? []).map((v) => ({
                      value: v._id,
                      label: `${v.name} (${v.vendorCode})`,
                    }))}
                  />
                )}
              />
            )}
            {errors.vendorId && <p className="text-xs text-error">{errors.vendorId.message}</p>}
          </div>
          <FormField
            id="po-date"
            label="Expected delivery (optional)"
            type="date"
            min={todayIst()}
            error={errors.expectedDeliveryDate?.message}
            {...register('expectedDeliveryDate')}
          />
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="po-notes">Notes (optional)</Label>
            <Textarea id="po-notes" {...register('notes')} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Lines</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          {!vendorId && (
            <p className="text-sm text-muted-foreground">
              Choose a vendor to see its orderable products.
            </p>
          )}
          {vendorId && products.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">This vendor has no orderable products.</p>
          )}
          {fields.map((f, index) => {
            const line = items[index];
            const product = byId.get(line?.productId);
            const options = (products.data ?? []).map((p) => ({
              value: p._id,
              label: `${p.name} (${p.sku})`,
            }));
            const old = snapshot.get(line?.productId);
            if (old && !product)
              options.push({
                value: line.productId,
                label: `${old.productName} (no longer orderable)`,
              });
            return (
              <div
                key={f.id}
                className="grid gap-2 rounded-md border p-3 sm:grid-cols-[1fr_8rem_auto] sm:items-start"
              >
                <div className="grid gap-1">
                  <Controller
                    control={control}
                    name={`items.${index}.productId`}
                    render={({ field }) => (
                      <FilterSelect
                        label={`Product for line ${index + 1}`}
                        value={field.value || undefined}
                        onChange={field.onChange}
                        allLabel={null}
                        className="w-full"
                        options={options}
                      />
                    )}
                  />
                  {product && (
                    <p className="text-xs text-muted-foreground">
                      <CurrencyDisplay paise={product.unitPricePaise} /> per {product.unit} · tax{' '}
                      {formatBps(product.taxRateBps)}
                    </p>
                  )}
                  {errors.items?.[index]?.productId && (
                    <p className="text-xs text-error">{errors.items[index].productId.message}</p>
                  )}
                </div>
                <div className="grid gap-1">
                  <Input
                    aria-label={`Quantity for line ${index + 1}`}
                    inputMode="numeric"
                    aria-invalid={errors.items?.[index]?.quantity ? true : undefined}
                    {...register(`items.${index}.quantity`)}
                  />
                  {errors.items?.[index]?.quantity && (
                    <p className="text-xs text-error">{errors.items[index].quantity.message}</p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove line ${index + 1}`}
                  disabled={fields.length === 1}
                  onClick={() => remove(index)}
                >
                  <Trash2 />
                </Button>
              </div>
            );
          })}
          {errors.items?.root && <p className="text-xs text-error">{errors.items.root.message}</p>}
          {errors.items?.message && <p className="text-xs text-error">{errors.items.message}</p>}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!vendorId || fields.length >= 100}
              onClick={() => append({ productId: '', quantity: '1' })}
            >
              <Plus aria-hidden="true" /> Add line
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Estimate</CardTitle>
        </CardHeader>
        <CardContent>
          {estimate ? (
            <dl className="grid max-w-xs gap-1 text-sm">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd>
                  <CurrencyDisplay paise={estimate.subtotalPaise} />
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Tax</dt>
                <dd>
                  <CurrencyDisplay paise={estimate.taxPaise} />
                </dd>
              </div>
              <div className="flex justify-between font-semibold text-navy">
                <dt>Estimated total</dt>
                <dd>
                  <CurrencyDisplay paise={estimate.totalPaise} />
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-error">The total is too large.</p>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            An estimate from current catalogue prices. The server calculates and stores the
            authoritative totals when you save.
          </p>
        </CardContent>
      </Card>

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={save.isPending}
          onClick={() => navigate(-1)}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending || stale}>
          {save.isPending ? 'Saving…' : isEdit ? 'Save draft' : 'Create draft'}
        </Button>
      </div>
    </form>
  );
}

export function Component() {
  const { id } = useParams();
  const po = useQuery({
    queryKey: ['purchase-order', id],
    queryFn: () => unwrap(api.get(`/purchase-orders/${id}`)),
    enabled: Boolean(id),
  });
  if (id && po.isPending) return <PageLoader />;
  if (id && po.error)
    return <ErrorState message={apiError(po.error).message} onRetry={po.refetch} />;
  return (
    <>
      <PageHeader
        title={id ? `Edit ${po.data.poNumber}` : 'New purchase order'}
        description="Drafts can be changed until they are submitted for approval."
      />
      <PoForm key={id ?? 'new'} po={id ? po.data : undefined} />
    </>
  );
}
