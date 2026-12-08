import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAuthAdapter } from '@/admin/server/auth';
import { requireAdminBasePath } from '@/admin/server/config';
import { getAdminSession } from '@/admin/server/session';
import { LoginScreen } from '@/admin/screens/LoginScreen';

export const metadata: Metadata = { title: 'Sign in' };

export default async function AdminSignInPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const basePath = requireAdminBasePath();
  if (await getAdminSession()) redirect(`${basePath}/dashboard`);
  const { reason } = await searchParams;
  const adapter = getAuthAdapter();
  return (
    <LoginScreen
      basePath={basePath}
      configured={adapter.configured}
      devMock={adapter.id === 'dev-mock'}
      reason={reason === 'expired' || reason === 'signed-out' || reason === 'signin' ? reason : undefined}
    />
  );
}
