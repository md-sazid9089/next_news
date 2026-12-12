import type { NextRequest } from 'next/server';
import { adminBasePath } from '@/admin/server/config';
import { sameOrigin } from '@/admin/server/request';
import { changePassword, disableMfa, regenerateRecoveryCodes, signOutOthers } from '@/staff/account';
import { audit } from '@/staff/audit';
import { clientInfo } from '@/staff/client';
import { staffAuthActive } from '@/staff/config';
import { one } from '@/staff/db';
import { confirmEnrollment, startEnrollment } from '@/staff/flows';
import { failure, json, readBody, sendAfter } from '@/staff/http';
import { listUserSessions, revokeSession, SESSION_COOKIE, validateSession } from '@/staff/sessions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Params = { params: Promise<{ action: string }> };

async function sessionFor(request: NextRequest) {
  if (!adminBasePath() || !staffAuthActive()) return null;
  return validateSession(request.cookies.get(SESSION_COOKIE)?.value);
}

export async function GET(request: NextRequest, { params }: Params) {
  const { action } = await params;
  try {
    const session = await sessionFor(request);
    if (!session) return json({ error: 'session-expired' }, 401);
    if (action !== 'overview') return json({ error: 'not-found' }, 404);
    const [sessions, codes] = await Promise.all([
      listUserSessions(session.userId),
      one<{ left: number; required: boolean }>(
        `SELECT (SELECT count(*)::int FROM staff_auth.recovery_codes WHERE user_id = u.id AND used_at IS NULL) AS left,
                (u.mfa_required OR u.role IN ('SUPER_ADMIN', 'EDITOR') OR s.require_mfa_all) AS required
           FROM staff_auth.users u CROSS JOIN staff_auth.settings s WHERE u.id = $1 AND s.id = 1`,
        [session.userId],
      ),
    ]);
    return json({
      user: { name: session.name, email: session.email, role: session.role },
      mfa: { enabled: session.mfaEnabled, required: Boolean(codes?.required), recoveryCodesLeft: codes?.left ?? 0 },
      fresh: session.fresh,
      currentSessionId: session.id,
      sessions,
    });
  } catch {
    return json({ error: 'unavailable' }, 503);
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  const { action } = await params;
  if (!sameOrigin(request)) return json({ error: 'forbidden' }, 403);
  try {
    const session = await sessionFor(request);
    if (!session) return json({ error: 'session-expired' }, 401);
    const info = clientInfo(request.headers);
    const body = await readBody(request);
    const ctx = { session, info };
    switch (action) {
      case 'enroll-start': {
        const result = await startEnrollment({ session });
        return result.ok ? json(result) : failure(result);
      }
      case 'enroll-confirm': {
        const result = await confirmEnrollment({ session }, body.code, info);
        if (!result.ok) return failure(result);
        sendAfter(result.notice, { targetId: session.userId });
        return json({ ok: true, recoveryCodes: result.recoveryCodes });
      }
      case 'change-password': {
        const result = await changePassword(ctx, body.currentPassword, body.newPassword);
        if (!result.ok) return failure(result);
        sendAfter(result.notice, { targetId: session.userId });
        return json({ ok: true });
      }
      case 'regenerate-codes': {
        const result = await regenerateRecoveryCodes(ctx);
        if (!result.ok) return failure(result);
        sendAfter(result.notice, { targetId: session.userId });
        return json({ ok: true, recoveryCodes: result.recoveryCodes });
      }
      case 'disable-mfa': {
        const result = await disableMfa(ctx);
        if (!result.ok) return failure(result);
        sendAfter(result.notice, { targetId: session.userId });
        return json({ ok: true });
      }
      case 'revoke-session': {
        const id = typeof body.id === 'string' && /^[0-9a-f-]{36}$/.test(body.id) ? body.id : null;
        if (!id) return json({ error: 'invalid-request' }, 400);
        const revoked = await revokeSession(id, 'revoked-by-owner', session.userId);
        if (revoked) await audit({ type: 'session.revoked', outcome: 'success', actorId: session.userId, targetId: session.userId, ipMasked: info.ipMasked, agent: info.agent, metadata: { reason: 'self', sessions: 1 } });
        return json({ ok: true, revoked, signedOut: id === session.id });
      }
      case 'signout-others':
        return json(await signOutOthers(ctx));
      default:
        return json({ error: 'not-found' }, 404);
    }
  } catch (error) {
    console.error('Account request failed', error instanceof Error ? error.message : 'unknown error');
    return json({ error: 'unavailable' }, 503);
  }
}
