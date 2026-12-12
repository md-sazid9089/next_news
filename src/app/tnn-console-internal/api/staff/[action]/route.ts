import type { NextRequest } from 'next/server';
import { adminBasePath } from '@/admin/server/config';
import { sameOrigin } from '@/admin/server/request';
import {
  cancelInvite,
  changeRole,
  createKey,
  getMfaPolicy,
  inviteStaff,
  listKeys,
  listStaff,
  resendInvite,
  resetMfaOf,
  revokeKey,
  revokeSessionsOf,
  rotateKey,
  sendResetLinkTo,
  setRequireMfaAll,
  setStatus,
  setUserMfaRequired,
} from '@/staff/admin';
import { audit, listSecurityEvents } from '@/staff/audit';
import { clientInfo } from '@/staff/client';
import { staffAuthActive, staffConfig } from '@/staff/config';
import { sendSecurityEmail } from '@/staff/email';
import type { Fail } from '@/staff/flows';
import { failure, json, readBody } from '@/staff/http';
import { can, type Permission } from '@/staff/rbac';
import { SESSION_COOKIE, validateSession } from '@/staff/sessions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Params = { params: Promise<{ action: string }> };

/** Every staff-administration action, the permission it needs, and whether it needs a re-authenticated (fresh) session. */
const ACTIONS: Record<string, { permission: Permission; fresh: boolean }> = {
  invite: { permission: 'staff.manage', fresh: true },
  'resend-invite': { permission: 'staff.manage', fresh: true },
  'cancel-invite': { permission: 'staff.manage', fresh: true },
  'change-role': { permission: 'staff.manage', fresh: true },
  'set-status': { permission: 'staff.manage', fresh: true },
  'revoke-sessions': { permission: 'staff.manage', fresh: true },
  'reset-mfa': { permission: 'staff.manage', fresh: true },
  'send-reset': { permission: 'staff.manage', fresh: true },
  'set-mfa-required': { permission: 'staff.manage', fresh: true },
  'set-mfa-policy': { permission: 'staff.manage', fresh: true },
  'create-key': { permission: 'keys.manage', fresh: true },
  'rotate-key': { permission: 'keys.manage', fresh: true },
  'revoke-key': { permission: 'keys.manage', fresh: true },
};

async function staffSession(request: NextRequest) {
  if (!adminBasePath() || !staffAuthActive()) return null;
  return validateSession(request.cookies.get(SESSION_COOKIE)?.value);
}

export async function GET(request: NextRequest, { params }: Params) {
  const { action } = await params;
  try {
    const session = await staffSession(request);
    if (!session) return json({ error: 'session-expired' }, 401);
    if (action === 'staff' && can(session.role, 'staff.manage')) {
      return json({ staff: await listStaff(), requireMfaAll: await getMfaPolicy(), emailTransport: staffConfig().email.transport });
    }
    if (action === 'keys' && can(session.role, 'keys.manage')) return json({ keys: await listKeys() });
    if (action === 'events' && can(session.role, 'audit.view')) {
      const target = request.nextUrl.searchParams.get('user');
      return json({ events: await listSecurityEvents(200, target && /^[0-9a-f-]{36}$/.test(target) ? target : undefined) });
    }
    return json({ error: 'forbidden' }, 403);
  } catch {
    return json({ error: 'unavailable' }, 503);
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  const { action } = await params;
  if (!sameOrigin(request)) return json({ error: 'forbidden' }, 403);
  const rule = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : undefined;
  if (!rule) return json({ error: 'not-found' }, 404);
  try {
    const session = await staffSession(request);
    if (!session) return json({ error: 'session-expired' }, 401);
    const info = clientInfo(request.headers);
    if (!can(session.role, rule.permission)) {
      await audit({ type: 'access.denied', outcome: 'failure', actorId: session.userId, ipMasked: info.ipMasked, agent: info.agent, metadata: { permission: rule.permission, resource: action } });
      return json({ error: 'forbidden' }, 403);
    }
    if (rule.fresh && !session.fresh) return json({ error: 'reauth-required' }, 403);
    const body = await readBody(request);
    const actor = { session, info };

    let result: { ok: true; email?: Parameters<typeof sendSecurityEmail>[0]; emailInvite?: boolean; key?: string; id?: string } | Fail;
    switch (action) {
      case 'invite': result = await inviteStaff(actor, body); break;
      case 'resend-invite': result = await resendInvite(actor, body.userId); break;
      case 'cancel-invite': result = await cancelInvite(actor, body.userId); break;
      case 'change-role': result = await changeRole(actor, body.userId, body.role); break;
      case 'set-status': result = await setStatus(actor, body.userId, body.status, body.reason); break;
      case 'revoke-sessions': result = await revokeSessionsOf(actor, body.userId); break;
      case 'reset-mfa': result = await resetMfaOf(actor, body.userId, body.reason); break;
      case 'send-reset': result = await sendResetLinkTo(actor, body.userId); break;
      case 'set-mfa-required': result = await setUserMfaRequired(actor, body.userId, body.required); break;
      case 'set-mfa-policy': result = await setRequireMfaAll(actor, body.required); break;
      case 'create-key': result = await createKey(actor, body); break;
      case 'rotate-key': result = await rotateKey(actor, body.id); break;
      case 'revoke-key': result = await revokeKey(actor, body.id, body.reason); break;
      default: return json({ error: 'not-found' }, 404);
    }
    if (!result.ok) return failure(result);
    // Administrator-triggered email is sent before answering so the screen can say whether it was delivered.
    const emailSent = result.email ? await sendSecurityEmail(result.email, { invite: result.emailInvite, actorId: session.userId }) : undefined;
    // A new key is in this one response only; it is never stored or retrievable again.
    return json({ ok: true, emailSent, key: result.key, id: result.id });
  } catch (error) {
    console.error('Staff administration request failed', error instanceof Error ? error.message : 'unknown error');
    return json({ error: 'unavailable' }, 503);
  }
}
