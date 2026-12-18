import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/forms/FormAlert';
import { FormField } from '@/components/forms/FormField';
import { PageLoader } from '@/components/shared/LoadingSkeleton';
import { api, apiError } from '@/lib/api';
import { AuthLayout } from './AuthLayout';
import { useHealth } from './useHealth';

// Mirrors the server rules (CR-04); the server remains the authority.
const schema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name').max(120),
    email: z.string().trim().min(1, 'Enter your email').pipe(z.email('Enter a valid email')),
    password: z
      .string()
      .min(12, 'Use at least 12 characters')
      .refine((v) => new TextEncoder().encode(v).length <= 72, 'Use at most 72 bytes'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'Passwords do not match',
  });

const backToLogin = (
  <Link className="font-medium text-primary hover:underline" to="/login">
    Back to sign in
  </Link>
);

export function RegisterPage() {
  const health = useHealth();
  const [result, setResult] = useState(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  if (health.isPending) return <PageLoader label="Connecting to the server…" />;

  if (!health.data?.registrationEnabled) {
    return (
      <AuthLayout title="Registration is closed" footer={backToLogin}>
        <p className="text-sm text-muted-foreground">
          Accounts are created by an administrator. Ask yours for access.
        </p>
      </AuthLayout>
    );
  }

  const onSubmit = async ({ name, email, password }) => {
    try {
      const res = await api.post('/auth/register', { name, email, password });
      setResult({ tone: 'success', message: res.data.message });
    } catch (error) {
      setResult({ tone: 'error', message: apiError(error).message });
    }
  };

  // The server answers the same way whether or not the email exists (CR-06).
  if (result?.tone === 'success') {
    return (
      <AuthLayout title="Request received" footer={backToLogin}>
        <FormAlert tone="success">{result.message}</FormAlert>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Request access"
      description="New accounts start as procurement officers and need administrator approval."
      footer={backToLogin}
    >
      <form className="grid gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <FormAlert>{result?.message}</FormAlert>
        <FormField
          id="name"
          label="Full name"
          autoComplete="name"
          error={errors.name?.message}
          {...register('name')}
        />
        <FormField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 12 characters."
          error={errors.password?.message}
          {...register('password')}
        />
        <FormField
          id="confirm"
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...register('confirm')}
        />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Sending…' : 'Request access'}
        </Button>
      </form>
    </AuthLayout>
  );
}
