import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { devMockAuthEnabled, requireAdminBasePath } from './config';

export const SESSION_COOKIE = 'tnn_admin_session';
export const STEP_COOKIE = 'tnn_admin_step';
export const SESSION_TTL_SECONDS = 8 * 60 * 60;
export const STEP_TTL_SECONDS = 5 * 60;

export type TokenStage = 'access-verified' | 'session';

export interface AdminTokenPayload {
  sub: 'super-admin';
  stage: TokenStage;
  sid: string;
  iat: number;
  exp: number;
}

const globalForDev = globalThis as unknown as { __tnnAdminDevSecret?: string };

/** HMAC secret. Production requires TNN_ADMIN_SESSION_SECRET (32+ chars); dev mock uses a per-process random secret. */
function sessionSecret(): string | null {
  const configured = process.env.TNN_ADMIN_SESSION_SECRET;
  if (configured && configured.length >= 32) return configured;
  if (devMockAuthEnabled()) {
    globalForDev.__tnnAdminDevSecret ??= randomBytes(32).toString('hex');
    return globalForDev.__tnnAdminDevSecret;
  }
  return null;
}

export function sessionSecretConfigured(): boolean {
  return sessionSecret() !== null;
}

function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

export function issueToken(stage: TokenStage, ttlSeconds: number): { token: string; payload: AdminTokenPayload } | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const now = Math.floor(Date.now() / 1000);
  const payload: AdminTokenPayload = { sub: 'super-admin', stage, sid: randomUUID(), iat: now, exp: now + ttlSeconds };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return { token: `${body}.${sign(body, secret)}`, payload };
}

export function verifyToken(token: string | undefined, stage: TokenStage): AdminTokenPayload | null {
  const secret = sessionSecret();
  if (!secret || !token) return null;
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as AdminTokenPayload;
    if (payload.sub !== 'super-admin' || payload.stage !== stage) return null;
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function cookieOptions(path: string, maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path,
    maxAge,
  };
}

export async function getAdminSession(): Promise<AdminTokenPayload | null> {
  const store = await cookies();
  return verifyToken(store.get(SESSION_COOKIE)?.value, 'session');
}

/** Server-side gate for every panel page; unauthenticated visitors go back to the private sign-in screen. */
export async function requireAdminSession(): Promise<{ session: AdminTokenPayload; basePath: string }> {
  const basePath = requireAdminBasePath();
  const session = await getAdminSession();
  if (!session) redirect(`${basePath}?reason=signin`);
  return { session, basePath };
}
