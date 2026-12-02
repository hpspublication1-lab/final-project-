import React from 'react';
import AdminShell from './components/AdminShell';
import { currentAdminArea } from '@/lib/admin/currentAdminArea';

/**
 * Every /admin page shares one menu, filtered to what the signed-in staff
 * member's role may open. Access itself is still enforced by the middleware
 * and each API route.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { area, email } = await currentAdminArea();
  return (
    <AdminShell area={area} email={email}>
      {children}
    </AdminShell>
  );
}
