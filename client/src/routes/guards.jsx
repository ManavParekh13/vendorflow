import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/features/auth/AuthContext';
import { ErrorState } from '@/components/shared/ErrorState';
import { PageLoader } from '@/components/shared/LoadingSkeleton';
import { apiError } from '@/lib/api';

export function ProtectedRoute() {
  const { token, user, loading, error, retry } = useAuth();
  const location = useLocation();
  if (!token) return <Navigate to="/login" replace state={{ from: location }} />;
  if (loading) return <PageLoader label="Loading your workspace…" />;
  if (!user) {
    return (
      <div className="mx-auto max-w-md p-8">
        <ErrorState message={apiError(error).message} onRetry={retry} />
      </div>
    );
  }
  return <Outlet />;
}

// Convenience only: the API enforces every permission itself.
export function RoleGuard({ roles }) {
  const { user } = useAuth();
  return roles.includes(user.role) ? <Outlet /> : <Navigate to="/403" replace />;
}
