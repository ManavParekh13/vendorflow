import { LayoutDashboard } from 'lucide-react';

// Each later phase adds its pages here; `roles` hides links the API would refuse anyway.
export const NAV_ITEMS = [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true }];

export const ROLE_LABELS = {
  ADMIN: 'Admin',
  PROCUREMENT_OFFICER: 'Procurement officer',
  APPROVER: 'Approver',
};
