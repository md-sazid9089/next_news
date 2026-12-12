import type { Metadata } from 'next';
import { getAuthAdapter } from '@/admin/server/auth';
import { isProduction } from '@/admin/server/config';
import { listAuthEvents } from '@/admin/server/securityLog';
import { SESSION_TTL_SECONDS, STEP_TTL_SECONDS } from '@/admin/server/session';
import { SecurityScreen } from '@/admin/screens/SecurityScreen';
import { AuditScreen } from '@/admin/screens/staff/AuditScreen';
import { requirePage } from '@/staff/guard';
import { FRESH_SECONDS, SESSION_ABSOLUTE_SECONDS, SESSION_IDLE_SECONDS } from '@/staff/sessions';

export const metadata: Metadata = { title: 'Security & Audit' };
export const dynamic = 'force-dynamic';

export default async function SecurityPage() {
  const { principal } = await requirePage('/security');
  if (principal.kind === 'staff') {
    return <AuditScreen policy={{ sessionHours: SESSION_ABSOLUTE_SECONDS / 3600, idleMinutes: SESSION_IDLE_SECONDS / 60, freshMinutes: FRESH_SECONDS / 60 }} />;
  }
  return (
    <SecurityScreen
      mode={getAuthAdapter().id}
      production={isProduction}
      session={{ id: `${principal.sid.slice(0, 8)}…`, issuedAt: new Date(principal.issuedAt).toISOString(), expiresAt: new Date(principal.expiresAt).toISOString(), ttlHours: SESSION_TTL_SECONDS / 3600 }}
      events={await listAuthEvents()}
      policy={{ maxFailures: 5, windowMinutes: 15, stepTtlMinutes: STEP_TTL_SECONDS / 60 }}
    />
  );
}
