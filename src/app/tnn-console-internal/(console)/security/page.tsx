import type { Metadata } from 'next';
import { getAuthAdapter } from '@/admin/server/auth';
import { isProduction } from '@/admin/server/config';
import { listAuthEvents } from '@/admin/server/securityLog';
import { SESSION_TTL_SECONDS, STEP_TTL_SECONDS, requireAdminSession } from '@/admin/server/session';
import { SecurityScreen } from '@/admin/screens/SecurityScreen';

export const metadata: Metadata = { title: 'Security & Audit' };
export const dynamic = 'force-dynamic';

export default async function SecurityPage() {
  const { session } = await requireAdminSession();
  return (
    <SecurityScreen
      mode={getAuthAdapter().id}
      production={isProduction}
      session={{ id: `${session.sid.slice(0, 8)}…`, issuedAt: new Date(session.iat * 1000).toISOString(), expiresAt: new Date(session.exp * 1000).toISOString(), ttlHours: SESSION_TTL_SECONDS / 3600 }}
      events={await listAuthEvents()}
      policy={{ maxFailures: 5, windowMinutes: 15, stepTtlMinutes: STEP_TTL_SECONDS / 60 }}
    />
  );
}
