import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, Navigate, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/forms/FormAlert';
import { FormField } from '@/components/forms/FormField';
import { apiError } from '@/lib/api';
import { AuthLayout } from './AuthLayout';
import { useAuth } from './AuthContext';
import { useHealth } from './useHealth';

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email').pipe(z.email('Enter a valid email')),
  password: z.string().min(1, 'Enter your password'),
});

// Unknown email and wrong password share one message, as on the server (CR-07).
const LOGIN_MESSAGES = {
  INVALID_CREDENTIALS: 'Email or password is incorrect.',
  ACCOUNT_PENDING: 'Your account is waiting for an administrator to activate it.',
  ACCOUNT_DEACTIVATED: 'This account has been deactivated. Contact an administrator.',
  RATE_LIMITED: 'Too many sign-in attempts. Wait a few minutes and try again.',
};

export function LoginPage() {
  const { token, expired, signIn } = useAuth();
  const location = useLocation();
  const health = useHealth();
  const [formError, setFormError] = useState(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  if (token) return <Navigate to={location.state?.from?.pathname ?? '/'} replace />;

  const onSubmit = async (values) => {
    setFormError(null);
    try {
      await signIn(values);
    } catch (error) {
      const { code, message } = apiError(error);
      setFormError(LOGIN_MESSAGES[code] ?? message);
    }
  };

  return (
    <AuthLayout
      title="Sign in"
      description="Use the account your administrator gave you."
      footer={
        health.data?.registrationEnabled && (
          <>
            No account?{' '}
            <Link className="font-medium text-primary hover:underline" to="/register">
              Request access
            </Link>
          </>
        )
      }
    >
      <form className="grid gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        {expired && !formError && (
          <FormAlert tone="info">Your session ended. Sign in again to continue.</FormAlert>
        )}
        {health.isPending && (
          <FormAlert tone="info">
            Connecting to the server. After a period of inactivity this can take up to a minute.
          </FormAlert>
        )}
        <FormAlert>{formError}</FormAlert>
        <FormField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          autoFocus
          error={errors.email?.message}
          {...register('email')}
        />
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </AuthLayout>
  );
}
