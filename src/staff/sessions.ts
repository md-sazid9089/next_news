/**
 * Revocable database sessions. The browser holds only a random 256-bit token in an HttpOnly, Secure, SameSite=Strict
 * cookie scoped to the private newsroom path; the database holds its SHA-256 digest. Every request re-checks the row
 * (no signed-cookie cache), so revocation, suspension and expiry take effect immediately, and a database error fails closed.
 */
import { randomToken, tokenDigest } from './crypto';
import type { ClientInfo } from './client';
import { one, q, type Queryable } from './db';
import type { Role } from './rbac';

export const SESSION_COOKIE = 'tnn_staff_session';
export const GATE_COOKIE = 'tnn_gate';
export const CHALLENGE_COOKIE = 'tnn_challenge';

export const SESSION_ABSOLUTE_SECONDS = 8 * 60 * 60;
export const SESSION_IDLE_SECONDS = 30 * 60;
export const FRESH_SECONDS = 5 * 60;
export const GATE_SECONDS = 5 * 60;
export const CHALLENGE_SECONDS = 5 * 60;
export const ENROLL_SECONDS = 15 * 60;

export interface StaffSession {
  id: string;
  userId: string;
  keyId: string | null;
  email: string;
  name: string;
  role: Role;
  mfaVerified: boolean;
  mfaEnabled: boolean;
  createdAt: string;
  expiresAt: string;
  lastSeenAt: string;
  fresh: boolean;
}

export function cookieOptions(path: string, maxAge: number) {
  return { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' as const, path, maxAge };
}

/** Gate grants and sign-in challenges are only ever sent to the auth endpoints. */
export const authCookiePath = (base: string) => `${base}/api/auth`;

export async function createSession(
  client: Queryable,
  input: { userId: string; keyId: string | null; mfaVerified: boolean; info: ClientInfo },
): Promise<string> {
  const token = randomToken(32);
  await client.query(
    `INSERT INTO staff_auth.sessions (token_hash, user_id, key_id, mfa_verified, expires_at, ip_masked, agent)
     VALUES ($1, $2, $3, $4, now() + make_interval(secs => $5), $6, $7)`,
    [tokenDigest(token), input.userId, input.keyId, input.mfaVerified, SESSION_ABSOLUTE_SECONDS, input.info.ipMasked, input.info.agent],
  );
  await client.query('UPDATE staff_auth.users SET last_login_at = now() WHERE id = $1', [input.userId]);
  return token;
}

interface SessionRow {
  id: string;
  user_id: string;
  key_id: string | null;
  email: string;
  name: string;
  role: Role;
  mfa_verified: boolean;
  totp_enabled_at: string | null;
  created_at: string;
  expires_at: string;
  last_seen_at: string;
  fresh: boolean;
  touch: boolean;
}

/**
 * The live session for a cookie token, or null. Throws on database errors so callers fail closed. `touch` records
 * activity for the idle timeout; background status polls pass false so an open tab alone never keeps a session alive.
 */
export async function validateSession(token: string | undefined, touch = true): Promise<StaffSession | null> {
  if (!token || token.length > 100) return null;
  const row = await one<SessionRow>(
    `SELECT s.id, s.user_id, s.key_id, u.email, u.name, u.role, s.mfa_verified, u.totp_enabled_at, s.created_at, s.expires_at, s.last_seen_at,
            s.fresh_at > now() - make_interval(secs => $2) AS fresh,
            s.last_seen_at < now() - interval '60 seconds' AS touch
       FROM staff_auth.sessions s JOIN staff_auth.users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()
        AND s.last_seen_at > now() - make_interval(secs => $3) AND u.status = 'active'`,
    [tokenDigest(token), FRESH_SECONDS, SESSION_IDLE_SECONDS],
  );
  if (!row) return null;
  if (touch && row.touch) await q('UPDATE staff_auth.sessions SET last_seen_at = now() WHERE id = $1 AND revoked_at IS NULL', [row.id]);
  return {
    id: row.id,
    userId: row.user_id,
    keyId: row.key_id,
    email: row.email,
    name: row.name,
    role: row.role,
    mfaVerified: row.mfa_verified,
    mfaEnabled: Boolean(row.totp_enabled_at),
    createdAt: new Date(row.created_at).toISOString(),
    expiresAt: new Date(row.expires_at).toISOString(),
    lastSeenAt: new Date(row.last_seen_at).toISOString(),
    fresh: row.fresh,
  };
}

export async function markFresh(sessionId: string): Promise<void> {
  await q('UPDATE staff_auth.sessions SET fresh_at = now(), last_seen_at = now() WHERE id = $1 AND revoked_at IS NULL', [sessionId]);
}

export async function revokeSession(sessionId: string, reason: string, userId?: string): Promise<boolean> {
  const rows = await q(
    `UPDATE staff_auth.sessions SET revoked_at = now(), revoked_reason = $2
      WHERE id = $1 AND revoked_at IS NULL AND ($3::uuid IS NULL OR user_id = $3) RETURNING id`,
    [sessionId, reason, userId ?? null],
  );
  return rows.length > 0;
}

/** Revokes every live session of a user (optionally keeping one) and returns how many were revoked. */
export async function revokeUserSessions(client: Queryable, userId: string, reason: string, keepSessionId?: string): Promise<number> {
  const result = await client.query(
    `UPDATE staff_auth.sessions SET revoked_at = now(), revoked_reason = $2
      WHERE user_id = $1 AND revoked_at IS NULL AND ($3::uuid IS NULL OR id <> $3)`,
    [userId, reason, keepSessionId ?? null],
  );
  return result.rowCount ?? 0;
}

export interface SessionListing {
  id: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  ip_masked: string;
  agent: string;
  mfa_verified: boolean;
}

export async function listUserSessions(userId: string): Promise<SessionListing[]> {
  return q<SessionListing>(
    `SELECT id, created_at, last_seen_at, expires_at, ip_masked, agent, mfa_verified FROM staff_auth.sessions
      WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now() AND last_seen_at > now() - make_interval(secs => $2)
      ORDER BY last_seen_at DESC`,
    [userId, SESSION_IDLE_SECONDS],
  );
}

/** Housekeeping: drop expired grants, challenges and stale rate-limit windows (sessions and tokens are kept for audit). */
export async function pruneEphemeral(): Promise<void> {
  await q(`DELETE FROM staff_auth.gate_grants WHERE expires_at < now() - interval '1 day'`);
  await q(`DELETE FROM staff_auth.challenges WHERE expires_at < now() - interval '1 day'`);
  await q(`DELETE FROM staff_auth.rate_limits WHERE window_start < now() - interval '1 day'`);
}
