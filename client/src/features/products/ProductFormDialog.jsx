import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { FormField } from '@/components/forms/FormField';
import { useApiMutation } from '@/hooks/useApiMutation';
import { useOptions } from '@/hooks/useList';
import { api, unwrap } from '@/lib/api';
import { formatPaise, parsePercentToBps, parseRupees } from '@/lib/money';

const wholeNumber = (label) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,9}$/, `${label} must be a whole number`);

const schema = (isEdit) =>
  z.object({
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9-]{1,29}$/, 'Use 2-30 letters, digits or hyphens'),
    vendorId: isEdit ? z.string() : z.string().min(1, 'Choose a vendor'),
    name: z.string().trim().min(1, 'Enter a name').max(120),
    description: z.string().trim().max(1000, 'At most 1,000 characters'),
    category: z.string().trim().min(1, 'Enter a category').max(120),
    unit: z.string().trim().min(1, 'Enter a unit, for example piece or box').max(120),
    price: z
      .string()
      .refine((v) => parseRupees(v) !== null, 'Enter an amount like 1250 or 1,250.50'),
    taxRate: z
      .string()
      .refine(
        (v) => parsePercentToBps(v) !== null && parsePercentToBps(v) <= 10_000,
        'Enter a rate from 0 to 100',
      ),
    reorderLevel: wholeNumber('Reorder level'),
    stockQuantity: wholeNumber('Opening stock'),
  });

const toForm = (p) => ({
  sku: p?.sku ?? '',
  vendorId: p ? String(p.vendorId) : '',
  name: p?.name ?? '',
  description: p?.description ?? '',
  category: p?.category ?? '',
  unit: p?.unit ?? 'piece',
  price: p ? formatPaise(p.unitPricePaise).slice(1) : '',
  taxRate: p ? String(p.taxRateBps / 100) : '18',
  reorderLevel: String(p?.reorderLevel ?? 0),
  stockQuantity: '0',
});

function toBody(values, isEdit) {
  const body = {
    name: values.name,
    category: values.category,
    unit: values.unit,
    unitPricePaise: parseRupees(values.price),
    taxRateBps: parsePercentToBps(values.taxRate),
    reorderLevel: Number(values.reorderLevel),
    ...(values.description ? { description: values.description } : {}),
  };
  // SKU, vendor and stock are fixed after creation; only receiving changes stock (D-10).
  return isEdit
    ? body
    : {
        ...body,
        sku: values.sku,
        vendorId: values.vendorId,
        stockQuantity: Number(values.stockQuantity),
      };
}

export function ProductFormDialog({ open, onOpenChange, product, defaultVendorId }) {
  const isEdit = Boolean(product);
  const vendors = useOptions('/vendors', { status: 'ACTIVE', sort: 'name' }, open && !isEdit);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema(isEdit)),
    values: {
      ...toForm(product),
      ...(defaultVendorId && !product ? { vendorId: defaultVendorId } : {}),
    },
  });

  const save = useApiMutation({
    mutationFn: (values) =>
      unwrap(
        isEdit
          ? api.patch(`/products/${product._id}`, toBody(values, true))
          : api.post('/products', toBody(values, false)),
      ),
    invalidate: [['/products']],
    success: isEdit ? 'Product updated' : 'Product created',
    onSuccess: () => onOpenChange(false),
  });

  const field = (name, label, props = {}) => (
    <FormField
      id={`product-${name}`}
      label={label}
      error={errors[name]?.message}
      {...props}
      {...register(name)}
    />
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit ${product.name}` : 'New product'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'SKU, vendor and stock cannot be edited. Stock changes only when goods are received.'
              : 'Opening stock is set once, here. After that only receiving changes it.'}
          </DialogDescription>
        </DialogHeader>
        <form
          id="product-form"
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={handleSubmit((v) => save.mutate(v))}
          noValidate
        >
          {field('sku', 'SKU', { disabled: isEdit, className: 'uppercase' })}
          {isEdit ? (
            <FormField
              id="product-vendor"
              label="Vendor"
              disabled
              value={product.vendor?.name ?? ''}
              readOnly
            />
          ) : (
            <div className="grid gap-1.5">
              <Label htmlFor="product-vendor">Vendor</Label>
              <Controller
                control={control}
                name="vendorId"
                render={({ field: f }) => (
                  <FilterSelect
                    id="product-vendor"
                    label="Vendor"
                    value={f.value || undefined}
                    onChange={f.onChange}
                    allLabel={null}
                    className="w-full"
                    options={(vendors.data ?? []).map((v) => ({
                      value: v._id,
                      label: `${v.name} (${v.vendorCode})`,
                    }))}
                  />
                )}
              />
              {errors.vendorId && <p className="text-xs text-error">{errors.vendorId.message}</p>}
            </div>
          )}
          {field('name', 'Name')}
          {field('category', 'Category')}
          {field('unit', 'Unit')}
          {field('price', 'Unit price (₹, before tax)', { inputMode: 'decimal' })}
          {field('taxRate', 'Tax rate (%)', { inputMode: 'decimal' })}
          {field('reorderLevel', 'Reorder level', { inputMode: 'numeric' })}
          {!isEdit && field('stockQuantity', 'Opening stock', { inputMode: 'numeric' })}
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="product-description">Description (optional)</Label>
            <Textarea id="product-description" {...register('description')} />
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" disabled={save.isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="product-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save product'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
