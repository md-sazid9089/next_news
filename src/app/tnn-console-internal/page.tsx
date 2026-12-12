import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAuthAdapter } from '@/admin/server/auth';
import { requireAdminBasePath } from '@/admin/server/config';
import { LoginScreen } from '@/admin/screens/LoginScreen';
import { legacyAuthAllowed, staffAuthActive } from '@/staff/config';
import { currentPrincipal } from '@/staff/principal';

export const metadata: Metadata = { title: 'Sign in' };

const REASONS = ['expired', 'signed-out', 'signin', 'idle'] as const;

export default async function AdminSignInPage({ searchParams }: { searchParams: Promise<{ reason?: string; legacy?: string }> }) {
  const basePath = requireAdminBasePath();
  if (await currentPrincipal()) redirect(`${basePath}/dashboard`);
  const { reason, legacy } = await searchParams;
  const adapter = getAuthAdapter();
  const staff = staffAuthActive();
  // In transition mode both sign-in methods exist; the shared-key form is reachable only via ?legacy=1.
  const legacyAvailable = legacyAuthAllowed() && adapter.configured;
  const mode = staff && !(legacy === '1' && legacyAvailable) ? 'staff' : 'legacy';
  return (
    <LoginScreen
      basePath={basePath}
      mode={mode}
      configured={mode === 'staff' ? true : adapter.configured}
      devMock={adapter.id === 'dev-mock'}
      legacyAvailable={staff && legacyAvailable}
      reason={(REASONS as readonly string[]).includes(reason ?? '') ? (reason as (typeof REASONS)[number]) : undefined}
    />
  );
}
