import { PageHeader } from '@/components/shared/PageHeader';
import { ROLE_LABELS } from '@/components/layout/nav';
import { useAuth } from '@/features/auth/AuthContext';

// The KPI dashboard arrives with its API in Phase 9; until then this only greets the user.
export function DashboardPage() {
  const { user } = useAuth();
  return (
    <PageHeader
      title={`Welcome, ${user.name}`}
      description={`Signed in as ${ROLE_LABELS[user.role]}.`}
    />
  );
}
