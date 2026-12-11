import type { ReactNode } from 'react';
import { AdminShell } from '@/admin/components/shell/AdminShell';
import { requireAdminSession } from '@/admin/server/session';

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const { session, basePath } = await requireAdminSession();
  return (
    <AdminShell basePath={basePath} sessionExpiresAt={session.exp * 1000}>
      {children}
    </AdminShell>
  );
}
