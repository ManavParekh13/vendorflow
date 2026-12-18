import { useForm } from 'react-hook-form';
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
import { FormField } from '@/components/forms/FormField';
import { useApiMutation } from '@/hooks/useApiMutation';
import { api, unwrap } from '@/lib/api';

const required = (label) => z.string().trim().min(1, `Enter the ${label}`).max(120);
const optional = z.string().trim().max(120);

const schema = z.object({
  vendorCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9-]{1,29}$/, 'Use 2-30 letters, digits or hyphens'),
  name: required('vendor name'),
  companyName: required('company name'),
  email: z.string().trim().min(1, 'Enter an email').pipe(z.email('Enter a valid email')),
  phone: z.string().trim().min(1, 'Enter a phone number').max(30),
  category: optional,
  line1: required('address'),
  line2: optional,
  city: required('city'),
  state: required('state'),
  postalCode: required('postal code'),
  country: required('country'),
});

const toForm = (v) => ({
  vendorCode: v?.vendorCode ?? '',
  name: v?.name ?? '',
  companyName: v?.companyName ?? '',
  email: v?.email ?? '',
  phone: v?.phone ?? '',
  category: v?.category ?? '',
  line1: v?.address?.line1 ?? '',
  line2: v?.address?.line2 ?? '',
  city: v?.address?.city ?? '',
  state: v?.address?.state ?? '',
  postalCode: v?.address?.postalCode ?? '',
  country: v?.address?.country ?? 'India',
});

// Optional fields are omitted when blank: the API rejects empty strings.
const toBody = (
  { vendorCode, category, line1, line2, city, state, postalCode, country, ...rest },
  isEdit,
) => ({
  ...(isEdit ? {} : { vendorCode }),
  ...rest,
  ...(category ? { category } : {}),
  address: { line1, ...(line2 ? { line2 } : {}), city, state, postalCode, country },
});

export function VendorFormDialog({ open, onOpenChange, vendor }) {
  const isEdit = Boolean(vendor);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), values: toForm(vendor) });

  const save = useApiMutation({
    mutationFn: (values) =>
      unwrap(
        isEdit
          ? api.patch(`/vendors/${vendor._id}`, toBody(values, true))
          : api.post('/vendors', toBody(values, false)),
      ),
    invalidate: [['/vendors'], ['vendor']],
    success: isEdit ? 'Vendor updated' : 'Vendor created',
    onSuccess: () => onOpenChange(false),
  });

  const field = (name, label, props = {}) => (
    <FormField
      id={`vendor-${name}`}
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
          <DialogTitle>{isEdit ? `Edit ${vendor.name}` : 'New vendor'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'The vendor code cannot be changed.'
              : 'All fields except category and address line 2 are required.'}
          </DialogDescription>
        </DialogHeader>
        <form
          id="vendor-form"
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={handleSubmit((v) => save.mutate(v))}
          noValidate
        >
          {field('vendorCode', 'Vendor code', { disabled: isEdit, className: 'uppercase' })}
          {field('name', 'Vendor name')}
          {field('companyName', 'Company name')}
          {field('category', 'Category (optional)')}
          {field('email', 'Email', { type: 'email' })}
          {field('phone', 'Phone', { type: 'tel' })}
          {field('line1', 'Address line 1')}
          {field('line2', 'Address line 2 (optional)')}
          {field('city', 'City')}
          {field('state', 'State')}
          {field('postalCode', 'Postal code')}
          {field('country', 'Country')}
        </form>
        <DialogFooter>
          <Button variant="outline" disabled={save.isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="vendor-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save vendor'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
