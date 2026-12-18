import {
  Boxes,
  ClipboardCheck,
  FileText,
  History,
  LayoutDashboard,
  Package,
  Truck,
  Users,
} from 'lucide-react';

// `roles` hides links the API would refuse anyway; the server stays the authority.
export const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/purchase-orders', label: 'Purchase orders', icon: FileText },
  { to: '/approvals', label: 'Approvals', icon: ClipboardCheck },
  { to: '/vendors', label: 'Vendors', icon: Truck },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/activity', label: 'Activity', icon: History },
  { to: '/settings/users', label: 'Users', icon: Users, roles: ['ADMIN'] },
];

export const ROLE_LABELS = {
  ADMIN: 'Admin',
  PROCUREMENT_OFFICER: 'Procurement officer',
  APPROVER: 'Approver',
};
