import { NextResponse, type NextRequest } from 'next/server';
import { getAuthAdapter } from '@/admin/server/auth';
import { adminBasePath } from '@/admin/server/config';
import { clearFailures, isLockedOut, recordAuthEvent, recordFailure } from '@/admin/server/securityLog';
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  STEP_COOKIE,
  STEP_TTL_SECONDS,
  cookieOptions,
  issueToken,
  verifyToken,
} from '@/admin/server/session';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

function clientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || '127.0.0.1';
}

function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function readKey(request: NextRequest): Promise<string | null> {
  try {
    const body = (await request.json()) as { key?: unknown };
    return typeof body.key === 'string' && body.key.length > 0 && body.key.length <= 512 ? body.key : null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const base = adminBasePath();
  if (!base || action !== 'session') return json({ error: 'not-found' }, 404);
  const session = verifyToken(request.cookies.get(SESSION_COOKIE)?.value, 'session');
  return session ? json({ authenticated: true, expiresAt: session.exp * 1000 }) : json({ authenticated: false }, 401);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const base = adminBasePath();
  if (!base) return json({ error: 'not-found' }, 404);
  if (!sameOrigin(request)) return json({ error: 'forbidden' }, 403);

  const ip = clientIp(request);
  const agent = request.headers.get('user-agent');

  if (action === 'logout') {
    recordAuthEvent('signed-out', ip, agent);
    const response = json({ ok: true, redirect: base });
    response.cookies.set(SESSION_COOKIE, '', cookieOptions(base, 0));
    response.cookies.set(STEP_COOKIE, '', cookieOptions(base, 0));
    return response;
  }

  if (action !== 'access-key' && action !== 'super-key') return json({ error: 'not-found' }, 404);

  const adapter = getAuthAdapter();
  if (!adapter.configured) return json({ error: 'not-configured' }, 503);

  const lock = isLockedOut(ip);
  if (lock.locked) {
    recordAuthEvent('locked-out', ip, agent);
    return json({ error: 'locked', retryAfterSeconds: lock.retryAfterSeconds }, 429);
  }

  const key = await readKey(request);
  if (!key) return json({ error: 'invalid-request' }, 400);

  if (action === 'super-key' && !verifyToken(request.cookies.get(STEP_COOKIE)?.value, 'access-verified')) {
    return json({ error: 'step-required' }, 401);
  }

  const step = action === 'access-key' ? 'access' : 'super';
  const valid = await adapter.verifyKey(step, key);
  if (!valid) {
    const remaining = recordFailure(ip);
    recordAuthEvent(step === 'access' ? 'access-key-rejected' : 'super-key-rejected', ip, agent);
    await pause(400);
    return json({ error: 'invalid-key', remainingAttempts: remaining }, 401);
  }

  if (step === 'access') {
    const issued = issueToken('access-verified', STEP_TTL_SECONDS);
    if (!issued) return json({ error: 'not-configured' }, 503);
    recordAuthEvent('access-key-accepted', ip, agent);
    const response = json({ ok: true, next: 'super-key', expiresInSeconds: STEP_TTL_SECONDS });
    response.cookies.set(STEP_COOKIE, issued.token, cookieOptions(base, STEP_TTL_SECONDS));
    return response;
  }

  const issued = issueToken('session', SESSION_TTL_SECONDS);
  if (!issued) return json({ error: 'not-configured' }, 503);
  clearFailures(ip);
  recordAuthEvent('super-key-accepted', ip, agent);
  const response = json({ ok: true, redirect: `${base}/dashboard` });
  response.cookies.set(STEP_COOKIE, '', cookieOptions(base, 0));
  response.cookies.set(SESSION_COOKIE, issued.token, cookieOptions(base, SESSION_TTL_SECONDS));
  return response;
}
