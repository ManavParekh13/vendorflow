import { createBrowserRouter } from 'react-router';
import { AppLayout } from '@/components/layout/AppLayout';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { ForbiddenPage, NotFoundPage, RouteErrorPage } from '@/pages/StatusPages';
import { ProtectedRoute, RoleGuard } from './guards';

// Feature pages load on demand, so signing in does not download every screen.
const BUYERS = ['ADMIN', 'PROCUREMENT_OFFICER'];

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            errorElement: <RouteErrorPage />,
            children: [
              { index: true, lazy: () => import('@/features/dashboard/DashboardPage') },
              { path: 'activity', lazy: () => import('@/features/activity/ActivityPage') },
              {
                path: 'purchase-orders',
                lazy: () => import('@/features/purchase-orders/PurchaseOrdersPage'),
              },
              {
                path: 'purchase-orders/:id',
                lazy: () => import('@/features/purchase-orders/PoDetailPage'),
              },
              { path: 'approvals', lazy: () => import('@/features/purchase-orders/ApprovalsPage') },
              { path: 'vendors', lazy: () => import('@/features/vendors/VendorsPage') },
              { path: 'vendors/:id', lazy: () => import('@/features/vendors/VendorDetailPage') },
              { path: 'products', lazy: () => import('@/features/products/ProductsPage') },
              { path: 'inventory', lazy: () => import('@/features/products/InventoryPage') },
              {
                element: <RoleGuard roles={BUYERS} />,
                children: [
                  {
                    path: 'purchase-orders/new',
                    lazy: () => import('@/features/purchase-orders/PoFormPage'),
                  },
                  {
                    path: 'purchase-orders/:id/edit',
                    lazy: () => import('@/features/purchase-orders/PoFormPage'),
                  },
                ],
              },
              {
                element: <RoleGuard roles={['ADMIN']} />,
                children: [
                  { path: 'settings/users', lazy: () => import('@/features/users/UsersPage') },
                ],
              },
              { path: '403', element: <ForbiddenPage /> },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
]);
