import { NextResponse, type NextRequest } from 'next/server';
import { getAuthAdapter } from '@/admin/server/auth';
import { adminBasePath } from '@/admin/server/config';
import { sameOrigin } from '@/admin/server/request';
import { clearFailures, guardedAttempt, recordAuthEvent } from '@/admin/server/securityLog';
import {
  SESSION_COOKIE as LEGACY_SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  STEP_COOKIE,
  STEP_TTL_SECONDS,
  cookieOptions as legacyCookieOptions,
  issueToken,
  verifyToken,
} from '@/admin/server/session';
import { audit } from '@/staff/audit';
import { clientInfo } from '@/staff/client';
import { legacyAuthAllowed, staffAuthActive } from '@/staff/config';
import { forgotPassword, reauthenticate, redeemKey, signIn, startEnrollment, confirmEnrollment, verifyMfa } from '@/staff/flows';
import { failure, json, pause, readBody, sendAfter } from '@/staff/http';
import { requestPrincipal } from '@/staff/principal';
import {
  CHALLENGE_COOKIE,
  CHALLENGE_SECONDS,
  ENROLL_SECONDS,
  GATE_COOKIE,
  GATE_SECONDS,
  SESSION_ABSOLUTE_SECONDS,
  SESSION_COOKIE,
  authCookiePath,
  cookieOptions,
  revokeSession,
  validateSession,
} from '@/staff/sessions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Params = { params: Promise<{ action: string }> };

const notFound = () => json({ error: 'not-found' }, 404);

export async function GET(request: NextRequest, { params }: Params) {
  const { action } = await params;
  if (!adminBasePath() || action !== 'session') return notFound();
  try {
    const principal = await requestPrincipal(request, false);
    if (!principal) return json({ authenticated: false }, 401);
    return json({ authenticated: true, kind: principal.kind, role: principal.role, expiresAt: principal.expiresAt });
  } catch {
    return json({ error: 'unavailable' }, 503);
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  const { action } = await params;
  const base = adminBasePath();
  if (!base) return notFound();
  if (!sameOrigin(request)) return json({ error: 'forbidden' }, 403);

  if (action === 'logout') return logout(request, base);
  if (action === 'access-key' || action === 'super-key') return legacyLogin(request, base, action);
  if (!staffAuthActive()) return notFound();

  const info = clientInfo(request.headers);
  const body = await readBody(request);
  const authPath = authCookiePath(base);
  try {
    switch (action) {
      case 'gate': {
        const key = typeof body.key === 'string' ? body.key : '';
        const result = await redeemKey(key, info);
        if (!result.ok) {
          await pause(300);
          return failure(result);
        }
        const response = json({ ok: true, next: 'password', expiresInSeconds: GATE_SECONDS });
        response.cookies.set(GATE_COOKIE, result.grant, cookieOptions(authPath, GATE_SECONDS));
        return response;
      }
      case 'signin': {
        const result = await signIn({ grant: request.cookies.get(GATE_COOKIE)?.value, email: body.email, password: body.password, info });
        if (!result.ok) {
          await pause(300);
          const response = failure(result);
          if (result.error === 'gate-required' || result.remainingAttempts === 0) response.cookies.set(GATE_COOKIE, '', cookieOptions(authPath, 0));
          return response;
        }
        const response = json(result.next === 'done' ? { ok: true, next: 'done', redirect: `${base}/dashboard` } : { ok: true, next: result.next });
        response.cookies.set(GATE_COOKIE, '', cookieOptions(authPath, 0));
        if (result.next === 'done') response.cookies.set(SESSION_COOKIE, result.session, cookieOptions(base, SESSION_ABSOLUTE_SECONDS));
        else response.cookies.set(CHALLENGE_COOKIE, result.challenge, cookieOptions(authPath, result.next === 'enroll' ? ENROLL_SECONDS : CHALLENGE_SECONDS));
        return response;
      }
      case 'mfa': {
        const result = await verifyMfa({ challenge: request.cookies.get(CHALLENGE_COOKIE)?.value, code: body.code, method: body.method, info });
        if (!result.ok) {
          await pause(300);
          const response = failure(result);
          if (result.error === 'challenge-expired') response.cookies.set(CHALLENGE_COOKIE, '', cookieOptions(authPath, 0));
          return response;
        }
        sendAfter(result.notice);
        const response = json({ ok: true, next: 'done', redirect: `${base}/dashboard` });
        response.cookies.set(CHALLENGE_COOKIE, '', cookieOptions(authPath, 0));
        response.cookies.set(SESSION_COOKIE, result.session, cookieOptions(base, SESSION_ABSOLUTE_SECONDS));
        return response;
      }
      case 'enroll-start': {
        const result = await startEnrollment({ challenge: request.cookies.get(CHALLENGE_COOKIE)?.value });
        return result.ok ? json(result) : failure(result);
      }
      case 'enroll-confirm': {
        const result = await confirmEnrollment({ challenge: request.cookies.get(CHALLENGE_COOKIE)?.value }, body.code, info);
        if (!result.ok) return failure(result);
        sendAfter(result.notice);
        // Recovery codes are returned in this response only; the session cookie is set now and the page shows the codes first.
        const response = json({ ok: true, recoveryCodes: result.recoveryCodes, redirect: `${base}/dashboard` });
        response.cookies.set(CHALLENGE_COOKIE, '', cookieOptions(authPath, 0));
        if (result.session) response.cookies.set(SESSION_COOKIE, result.session, cookieOptions(base, SESSION_ABSOLUTE_SECONDS));
        return response;
      }
      case 'forgot': {
        const result = await forgotPassword({ grant: request.cookies.get(GATE_COOKIE)?.value, email: body.email, info });
        if (!result.ok) return failure(result);
        sendAfter(result.email, { targetId: result.userId });
        return json({ ok: true });
      }
      case 'reauth': {
        const session = await validateSession(request.cookies.get(SESSION_COOKIE)?.value);
        if (!session) return json({ error: 'session-expired' }, 401);
        const result = await reauthenticate(session, { password: body.password, code: body.code, method: body.method }, info);
        if (!result.ok) {
          await pause(300);
          return failure(result);
        }
        return json({ ok: true, freshForSeconds: 300 });
      }
      default:
        return notFound();
    }
  } catch (error) {
    console.error('Staff authentication request failed', error instanceof Error ? error.message : 'unknown error');
    return json({ error: 'unavailable' }, 503);
  }
}

async function logout(request: NextRequest, base: string) {
  const info = clientInfo(request.headers);
  const response = json({ ok: true, redirect: base });
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    const session = staffAuthActive() ? await validateSession(token) : null;
    if (session) {
      await revokeSession(session.id, 'signed-out', session.userId);
      await audit({ type: 'session.signed-out', outcome: 'success', actorId: session.userId, targetId: session.userId, ipMasked: info.ipMasked, agent: info.agent });
    } else if (request.cookies.get(LEGACY_SESSION_COOKIE)?.value) {
      await recordAuthEvent('signed-out', info.ip, request.headers.get('user-agent'));
    }
  } catch {
    // Clearing the cookies below still signs this browser out.
  }
  response.cookies.set(SESSION_COOKIE, '', cookieOptions(base, 0));
  response.cookies.set(LEGACY_SESSION_COOKIE, '', legacyCookieOptions(base, 0));
  response.cookies.set(STEP_COOKIE, '', legacyCookieOptions(base, 0));
  return response;
}

/** The original two shared-key steps, available until STAFF_AUTH_MODE=staff. */
async function legacyLogin(request: NextRequest, base: string, action: 'access-key' | 'super-key') {
  if (!legacyAuthAllowed()) return notFound();
  const adapter = getAuthAdapter();
  if (!adapter.configured) return json({ error: 'not-configured' }, 503);

  const body = await readBody(request);
  const key = typeof body.key === 'string' && body.key.length > 0 && body.key.length <= 512 ? body.key : null;
  if (!key) return json({ error: 'invalid-request' }, 400);
  const { ip } = clientInfo(request.headers);
  const agent = request.headers.get('user-agent');

  if (action === 'super-key' && !verifyToken(request.cookies.get(STEP_COOKIE)?.value, 'access-verified')) {
    return json({ error: 'step-required' }, 401);
  }

  const step = action === 'access-key' ? 'access' : 'super';
  const outcome = await guardedAttempt(ip, () => adapter.verifyKey(step, key));
  if (outcome.locked) {
    await recordAuthEvent('locked-out', ip, agent);
    return json({ error: 'locked', retryAfterSeconds: outcome.retryAfterSeconds }, 429);
  }
  if (!outcome.valid) {
    await recordAuthEvent(step === 'access' ? 'access-key-rejected' : 'super-key-rejected', ip, agent);
    await pause(400);
    return json({ error: 'invalid-key', remainingAttempts: outcome.remaining }, 401);
  }

  if (step === 'access') {
    const issued = issueToken('access-verified', STEP_TTL_SECONDS);
    if (!issued) return json({ error: 'not-configured' }, 503);
    await recordAuthEvent('access-key-accepted', ip, agent);
    const response = json({ ok: true, next: 'super-key', expiresInSeconds: STEP_TTL_SECONDS });
    response.cookies.set(STEP_COOKIE, issued.token, legacyCookieOptions(base, STEP_TTL_SECONDS));
    return response;
  }

  const issued = issueToken('session', SESSION_TTL_SECONDS);
  if (!issued) return json({ error: 'not-configured' }, 503);
  await clearFailures(ip);
  await recordAuthEvent('super-key-accepted', ip, agent);
  const response: NextResponse = json({ ok: true, redirect: `${base}/dashboard` });
  response.cookies.set(STEP_COOKIE, '', legacyCookieOptions(base, 0));
  response.cookies.set(LEGACY_SESSION_COOKIE, issued.token, legacyCookieOptions(base, SESSION_TTL_SECONDS));
  return response;
}
