import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { DataTable } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { SearchInput, Toolbar } from '@/components/shared/Toolbar';
import { ROLE_LABELS } from '@/components/layout/nav';
import { useAuth } from '@/features/auth/AuthContext';
import { useApiMutation } from '@/hooks/useApiMutation';
import { useList } from '@/hooks/useList';
import { api } from '@/lib/api';
import { ROLES } from '@/lib/constants';
import { UserFormDialog } from './UserFormDialog';

const roleOptions = ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }));

export function Component() {
  const { user: me } = useAuth();
  const { query, filters, setFilter, setPage } = useList('/users', {});
  const [adding, setAdding] = useState(false);
  const [change, setChange] = useState(null); // { user, kind: 'role' | 'status', value }

  const mutation = useApiMutation({
    mutationFn: ({ user, kind, value }) =>
      api.patch(`/users/${user._id}/${kind}`, { [kind]: value }),
    invalidate: [['/users']],
    success: 'User updated',
    onSuccess: () => setChange(null),
  });

  // Self-changes and demo accounts are refused by the API (CR-03, D-06); the UI says why up front.
  const locked = (u) =>
    String(u._id) === String(me._id)
      ? 'This is you'
      : u.isDemoAccount
        ? 'Protected demo account'
        : null;

  const columns = [
    {
      key: 'name',
      header: 'User',
      cell: (u) => (
        <>
          <span className="font-medium text-navy">{u.name}</span>
          <span className="block text-xs text-muted-foreground">{u.email}</span>
        </>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      cell: (u) =>
        locked(u) ? (
          ROLE_LABELS[u.role]
        ) : (
          <FilterSelect
            label={`Role for ${u.name}`}
            value={u.role}
            allLabel={null}
            className="w-48"
            options={roleOptions}
            onChange={(value) => value !== u.role && setChange({ user: u, kind: 'role', value })}
          />
        ),
    },
    { key: 'status', header: 'Status', cell: (u) => <StatusBadge status={u.status} /> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'text-right',
      cell: (u) =>
        locked(u) ? (
          <span className="text-xs text-muted-foreground">{locked(u)}</span>
        ) : u.status === 'ACTIVE' ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setChange({ user: u, kind: 'status', value: 'DEACTIVATED' })}
          >
            Deactivate
          </Button>
        ) : (
          <Button size="sm" onClick={() => setChange({ user: u, kind: 'status', value: 'ACTIVE' })}>
            Activate
          </Button>
        ),
    },
  ];

  const describe = (c) =>
    c.kind === 'role'
      ? `${c.user.name} becomes ${ROLE_LABELS[c.value]}. This applies to their next request.`
      : c.value === 'ACTIVE'
        ? `${c.user.name} will be able to sign in.`
        : `${c.user.name} is signed out on their next request and cannot sign in.`;

  return (
    <>
      <PageHeader
        title="Users"
        description="Accounts, roles and access."
        actions={
          <Button onClick={() => setAdding(true)}>
            <UserPlus aria-hidden="true" /> Add user
          </Button>
        }
      />
      <Toolbar>
        <SearchInput
          label="Search name or email"
          value={filters.q}
          onChange={(v) => setFilter('q', v)}
        />
        <FilterSelect
          label="Role"
          value={filters.role}
          onChange={(v) => setFilter('role', v)}
          allLabel="All roles"
          options={roleOptions}
        />
        <FilterSelect
          label="Status"
          value={filters.status}
          onChange={(v) => setFilter('status', v)}
          allLabel="All statuses"
          options={[
            { value: 'PENDING', label: 'Pending' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'DEACTIVATED', label: 'Deactivated' },
          ]}
        />
      </Toolbar>
      <DataTable
        label="Users"
        columns={columns}
        rows={query.data?.items}
        isLoading={query.isPending}
        error={query.error}
        onRetry={query.refetch}
        pagination={query.data}
        onPageChange={setPage}
        empty={<EmptyState title="No users found" />}
      />
      <UserFormDialog open={adding} onOpenChange={setAdding} />
      <ConfirmDialog
        open={Boolean(change)}
        onOpenChange={(open) => !open && setChange(null)}
        title={
          change?.kind === 'role'
            ? 'Change role?'
            : change?.value === 'ACTIVE'
              ? 'Activate user?'
              : 'Deactivate user?'
        }
        description={change && describe(change)}
        confirmLabel="Confirm"
        destructive={change?.value === 'DEACTIVATED'}
        pending={mutation.isPending}
        onConfirm={() => mutation.mutate(change)}
      />
    </>
  );
}
