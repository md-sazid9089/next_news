import type { ReactNode } from 'react';
import { AdminShell } from '@/admin/components/shell/AdminShell';
import { requireConsole } from '@/staff/guard';
import { principalSummary } from '@/staff/principal';

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const { principal, basePath } = await requireConsole();
  return (
    <AdminShell basePath={basePath} principal={principalSummary(principal)}>
      {children}
    </AdminShell>
  );
}
