import { Controller, useForm } from 'react-hook-form';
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
import { FilterSelect } from '@/components/shared/FilterSelect';
import { FormField } from '@/components/forms/FormField';
import { ROLE_LABELS } from '@/components/layout/nav';
import { useApiMutation } from '@/hooks/useApiMutation';
import { api } from '@/lib/api';
import { ROLES } from '@/lib/constants';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(120),
  email: z.string().trim().min(1, 'Enter an email').pipe(z.email('Enter a valid email')),
  password: z
    .string()
    .min(12, 'Use at least 12 characters')
    .refine((v) => new TextEncoder().encode(v).length <= 72, 'Use at most 72 bytes'),
  role: z.enum(ROLES),
});

const empty = { name: '', email: '', password: '', role: 'PROCUREMENT_OFFICER' };

export function UserFormDialog({ open, onOpenChange }) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: empty,
  });
  const create = useApiMutation({
    mutationFn: (values) => api.post('/users', values),
    invalidate: [['/users']],
    success: 'User created',
    onSuccess: () => {
      reset(empty);
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !create.isPending && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add user</DialogTitle>
          <DialogDescription>
            The account is active at once. Share the password privately.
          </DialogDescription>
        </DialogHeader>
        <form
          id="user-form"
          className="grid gap-4"
          onSubmit={handleSubmit((v) => create.mutate(v))}
          noValidate
        >
          <FormField
            id="user-name"
            label="Name"
            error={errors.name?.message}
            {...register('name')}
          />
          <FormField
            id="user-email"
            label="Email"
            type="email"
            error={errors.email?.message}
            {...register('email')}
          />
          <FormField
            id="user-password"
            label="Initial password"
            type="password"
            autoComplete="new-password"
            hint="At least 12 characters."
            error={errors.password?.message}
            {...register('password')}
          />
          <div className="grid gap-1.5">
            <Label htmlFor="user-role">Role</Label>
            <Controller
              control={control}
              name="role"
              render={({ field }) => (
                <FilterSelect
                  id="user-role"
                  label="Role"
                  value={field.value}
                  onChange={field.onChange}
                  allLabel={null}
                  className="w-full"
                  options={ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
                />
              )}
            />
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" disabled={create.isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="user-form" disabled={create.isPending}>
            {create.isPending ? 'Creating…' : 'Create user'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
