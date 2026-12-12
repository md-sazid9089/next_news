/**
 * Super Admin operations: staff accounts, invitations, MFA policy and Staff Access Keys. Callers (the staff API route)
 * check the `staff.manage` / `keys.manage` permission and a fresh session first; these functions enforce the invariants:
 * the last active Super Admin can never be suspended, archived or demoted, and the last active key cannot be revoked.
 */
import { audit } from './audit';
import type { ClientInfo } from './client';
import { randomToken, tokenDigest } from './crypto';
import { q, tx, txOne, type Queryable } from './db';
import { accountLink, inviteEmail, noticeEmail, resetEmail, type EmailMessage } from './email';
import { createResetToken, fail, INVITE_SECONDS, normalizeEmail, userById, type Fail } from './flows';
import { createAccessKey } from './gate';
import { clearMfa } from './mfa';
import { isRole, ROLE_LABELS, roleRequiresMfa, type Role } from './rbac';
import { revokeUserSessions, type StaffSession } from './sessions';

export interface StaffListing {
  id: string;
  email: string;
  name: string;
  role: Role;
  department: string;
  status: string;
  mfa_required: boolean;
  mfa_enabled: boolean;
  recovery_left: number;
  last_login_at: string | null;
  created_at: string;
  sessions: number;
  invite_expires_at: string | null;
}

export async function listStaff(): Promise<StaffListing[]> {
  return q<StaffListing>(
    `SELECT u.id, u.email, u.name, u.role, u.department, u.status, u.mfa_required, (u.totp_enabled_at IS NOT NULL) AS mfa_enabled,
            (SELECT count(*)::int FROM staff_auth.recovery_codes r WHERE r.user_id = u.id AND r.used_at IS NULL) AS recovery_left,
            u.last_login_at, u.created_at,
            (SELECT count(*)::int FROM staff_auth.sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > now()
                AND s.last_seen_at > now() - interval '30 minutes') AS sessions,
            (SELECT max(t.expires_at) FROM staff_auth.tokens t WHERE t.user_id = u.id AND t.purpose = 'invite' AND t.consumed_at IS NULL
                AND t.revoked_at IS NULL AND t.expires_at > now()) AS invite_expires_at
       FROM staff_auth.users u ORDER BY (u.status = 'archived'), u.role, u.name`,
  );
}

export async function getMfaPolicy(): Promise<boolean> {
  const rows = await q<{ require_mfa_all: boolean }>('SELECT require_mfa_all FROM staff_auth.settings WHERE id = 1');
  return Boolean(rows[0]?.require_mfa_all);
}

type Actor = { session: StaffSession; info: ClientInfo };
type Done = { ok: true; email?: EmailMessage; emailInvite?: boolean };

const ev = (actor: Actor) => ({ actorId: actor.session.userId, ipMasked: actor.info.ipMasked, agent: actor.info.agent });

/** Locks every active Super Admin row, then reports whether removing `userId` would leave none. */
async function wouldOrphan(client: Queryable, userId: string): Promise<boolean> {
  const rows = (await client.query<{ id: string }>(`SELECT id FROM staff_auth.users WHERE role = 'SUPER_ADMIN' AND status = 'active' FOR UPDATE`)).rows;
  return rows.some((r) => r.id === userId) && rows.length <= 1;
}

async function issueInvite(client: Queryable, userId: string, createdBy: string): Promise<string> {
  await client.query(`UPDATE staff_auth.tokens SET revoked_at = now() WHERE user_id = $1 AND purpose = 'invite' AND consumed_at IS NULL AND revoked_at IS NULL`, [userId]);
  const token = randomToken(32);
  await client.query(
    `INSERT INTO staff_auth.tokens (purpose, token_hash, user_id, created_by, expires_at) VALUES ('invite', $1, $2, $3, now() + make_interval(secs => $4))`,
    [tokenDigest(token), userId, createdBy, INVITE_SECONDS],
  );
  return token;
}

export async function inviteStaff(actor: Actor, input: Record<string, unknown>): Promise<Done | Fail> {
  const email = normalizeEmail(input.email);
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const department = typeof input.department === 'string' ? input.department.trim().slice(0, 80) : '';
  const role = input.role;
  // The role comes from this authenticated Super Admin request and is stored server-side; acceptance never reads it from the browser.
  if (!email || !name || name.length > 120 || !isRole(role)) return fail('invalid-request', 400);
  return tx(async (client) => {
    const existing = await txOne<{ id: string; status: string }>(client, 'SELECT id, status FROM staff_auth.users WHERE email = $1', [email]);
    if (existing) return fail(existing.status === 'invited' ? 'already-invited' : 'already-exists', 409);
    const mfaRequired = input.mfaRequired === true || roleRequiresMfa(role);
    const user = await txOne<{ id: string }>(
      client,
      `INSERT INTO staff_auth.users (email, name, role, department, status, mfa_required, created_by) VALUES ($1, $2, $3, $4, 'invited', $5, $6) RETURNING id`,
      [email, name, role, department, mfaRequired, actor.session.userId],
    );
    const token = await issueInvite(client, user!.id, actor.session.userId);
    await audit({ type: 'invite.sent', outcome: 'success', ...ev(actor), targetId: user!.id, metadata: { role } }, client);
    return { ok: true, email: inviteEmail(email, name, ROLE_LABELS[role], accountLink('invite', token), actor.session.name), emailInvite: true };
  });
}

async function withTarget(actor: Actor, userId: unknown, work: (client: Queryable, user: NonNullable<Awaited<ReturnType<typeof userById>>>) => Promise<Done | Fail>): Promise<Done | Fail> {
  if (typeof userId !== 'string' || !/^[0-9a-f-]{36}$/.test(userId)) return fail('invalid-request', 400);
  return tx(async (client) => {
    const user = await userById(client, userId, true);
    if (!user) return fail('not-found', 404);
    return work(client, user);
  });
}

export const resendInvite = (actor: Actor, userId: unknown) =>
  withTarget(actor, userId, async (client, user) => {
    if (user.status !== 'invited') return fail('not-invited', 409);
    const token = await issueInvite(client, user.id, actor.session.userId);
    await audit({ type: 'invite.resent', outcome: 'success', ...ev(actor), targetId: user.id }, client);
    return { ok: true, email: inviteEmail(user.email, user.name, ROLE_LABELS[user.role], accountLink('invite', token), actor.session.name), emailInvite: true };
  });

export const cancelInvite = (actor: Actor, userId: unknown) =>
  withTarget(actor, userId, async (client, user) => {
    if (user.status !== 'invited') return fail('not-invited', 409);
    await client.query(`UPDATE staff_auth.tokens SET revoked_at = now() WHERE user_id = $1 AND purpose = 'invite' AND consumed_at IS NULL AND revoked_at IS NULL`, [user.id]);
    await client.query(`UPDATE staff_auth.users SET status = 'archived', updated_at = now() WHERE id = $1`, [user.id]);
    await audit({ type: 'invite.cancelled', outcome: 'success', ...ev(actor), targetId: user.id }, client);
    return { ok: true };
  });

export const changeRole = (actor: Actor, userId: unknown, role: unknown) =>
  withTarget(actor, userId, async (client, user) => {
    if (!isRole(role)) return fail('invalid-request', 400);
    if (user.role === role) return { ok: true };
    if (user.status === 'archived') return fail('archived', 409);
    if (user.role === 'SUPER_ADMIN' && (await wouldOrphan(client, user.id))) return fail('last-super-admin', 409);
    await client.query('UPDATE staff_auth.users SET role = $2, mfa_required = (mfa_required OR $3), updated_at = now() WHERE id = $1', [user.id, role, roleRequiresMfa(role)]);
    // New permissions apply on the next request anyway; signing out makes a newly required MFA enrollment happen at once.
    const sessions = await revokeUserSessions(client, user.id, 'role-changed');
    await audit({ type: 'staff.role-changed', outcome: 'success', ...ev(actor), targetId: user.id, metadata: { role, previousRole: user.role, sessions } }, client);
    return { ok: true };
  });

export const setStatus = (actor: Actor, userId: unknown, status: unknown, reason: unknown) =>
  withTarget(actor, userId, async (client, user) => {
    if (status !== 'suspended' && status !== 'archived' && status !== 'active') return fail('invalid-request', 400);
    const why = typeof reason === 'string' ? reason.trim().slice(0, 200) : '';
    if (status === 'active') {
      if (user.status !== 'suspended') return fail('not-suspended', 409);
      await client.query(`UPDATE staff_auth.users SET status = 'active', updated_at = now() WHERE id = $1`, [user.id]);
      await audit({ type: 'staff.reactivated', outcome: 'success', ...ev(actor), targetId: user.id, metadata: { reason: why } }, client);
      return { ok: true };
    }
    if (user.id === actor.session.userId) return fail('cannot-change-self', 409);
    if (user.status === 'archived') return fail('archived', 409);
    if (user.role === 'SUPER_ADMIN' && (await wouldOrphan(client, user.id))) return fail('last-super-admin', 409);
    await client.query('UPDATE staff_auth.users SET status = $2, updated_at = now() WHERE id = $1', [user.id, status]);
    await client.query('UPDATE staff_auth.tokens SET revoked_at = now() WHERE user_id = $1 AND consumed_at IS NULL AND revoked_at IS NULL', [user.id]);
    await client.query('UPDATE staff_auth.challenges SET revoked_at = now() WHERE user_id = $1 AND consumed_at IS NULL AND revoked_at IS NULL', [user.id]);
    const sessions = await revokeUserSessions(client, user.id, status);
    await audit({ type: status === 'suspended' ? 'staff.suspended' : 'staff.archived', outcome: 'success', ...ev(actor), targetId: user.id, metadata: { reason: why, sessions } }, client);
    return { ok: true };
  });

export const revokeSessionsOf = (actor: Actor, userId: unknown) =>
  withTarget(actor, userId, async (client, user) => {
    const sessions = await revokeUserSessions(client, user.id, 'revoked-by-admin', user.id === actor.session.userId ? actor.session.id : undefined);
    await audit({ type: 'session.revoked', outcome: 'success', ...ev(actor), targetId: user.id, metadata: { sessions, reason: 'admin' } }, client);
    return { ok: true };
  });

export const resetMfaOf = (actor: Actor, userId: unknown, reason: unknown) =>
  withTarget(actor, userId, async (client, user) => {
    const why = typeof reason === 'string' ? reason.trim().slice(0, 200) : '';
    if (why.length < 4) return fail('reason-required', 400);
    if (user.id === actor.session.userId) return fail('cannot-change-self', 409);
    await clearMfa(client, user.id);
    const sessions = await revokeUserSessions(client, user.id, 'mfa-reset');
    await audit({ type: 'mfa.reset', outcome: 'success', ...ev(actor), targetId: user.id, metadata: { reason: why, sessions } }, client);
    return {
      ok: true,
      email: noticeEmail('mfa-changed', user.email, user.name, 'Your two-step verification was reset', [
        `${actor.session.name} reset two-step verification on your newsroom account. You will set up your authenticator again the next time you sign in.`,
      ]),
    };
  });

export const sendResetLinkTo = (actor: Actor, userId: unknown) =>
  withTarget(actor, userId, async (client, user) => {
    if (user.status !== 'active' || !user.password_hash) return fail('not-active', 409);
    const token = await createResetToken(client, user.id, actor.session.userId);
    await audit({ type: 'password.reset-requested', outcome: 'success', ...ev(actor), targetId: user.id, metadata: { reason: 'sent-by-admin' } }, client);
    return { ok: true, email: resetEmail(user.email, user.name, accountLink('reset', token)) };
  });

export const setUserMfaRequired = (actor: Actor, userId: unknown, required: unknown) =>
  withTarget(actor, userId, async (client, user) => {
    if (typeof required !== 'boolean') return fail('invalid-request', 400);
    if (!required && roleRequiresMfa(user.role)) return fail('mfa-mandatory-for-role', 409);
    await client.query('UPDATE staff_auth.users SET mfa_required = $2, updated_at = now() WHERE id = $1', [user.id, required]);
    let sessions = 0;
    if (required && !user.totp_enabled_at) sessions = await revokeUserSessions(client, user.id, 'mfa-required');
    await audit({ type: 'staff.mfa-policy', outcome: 'success', ...ev(actor), targetId: user.id, metadata: { required, sessions } }, client);
    return { ok: true };
  });

export async function setRequireMfaAll(actor: Actor, required: unknown): Promise<Done | Fail> {
  if (typeof required !== 'boolean') return fail('invalid-request', 400);
  return tx(async (client) => {
    await client.query('UPDATE staff_auth.settings SET require_mfa_all = $1, updated_at = now(), updated_by = $2 WHERE id = 1', [required, actor.session.userId]);
    let sessions = 0;
    if (required) {
      const result = await client.query(
        `UPDATE staff_auth.sessions s SET revoked_at = now(), revoked_reason = 'mfa-required'
           FROM staff_auth.users u WHERE u.id = s.user_id AND s.revoked_at IS NULL AND u.totp_enabled_at IS NULL`,
      );
      sessions = result.rowCount ?? 0;
    }
    await audit({ type: 'staff.mfa-policy', outcome: 'success', ...ev(actor), metadata: { scope: 'all-staff', required, sessions } }, client);
    return { ok: true };
  });
}

// ─── Staff Access Keys ───────────────────────────────────────────────────────

export interface KeyListing {
  id: string;
  name: string;
  created_at: string;
  created_by: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  revoked_reason: string | null;
  last_used_at: string | null;
  rotated_from: string | null;
  active: boolean;
}

export async function listKeys(): Promise<KeyListing[]> {
  return q<KeyListing>(
    `SELECT k.id, k.name, k.created_at, u.name AS created_by, k.expires_at, k.revoked_at, k.revoked_reason, k.last_used_at, k.rotated_from,
            (k.revoked_at IS NULL AND (k.expires_at IS NULL OR k.expires_at > now())) AS active
       FROM staff_auth.access_keys k LEFT JOIN staff_auth.users u ON u.id = k.created_by
      ORDER BY active DESC, k.created_at DESC LIMIT 100`,
  );
}

function keyName(input: unknown): string | null {
  const name = typeof input === 'string' ? input.trim() : '';
  return name.length >= 1 && name.length <= 80 ? name : null;
}

function expiry(input: unknown): string | null | false {
  if (input === undefined || input === null || input === '') return null;
  if (typeof input !== 'string') return false;
  const at = Date.parse(input);
  return Number.isNaN(at) || at <= Date.now() ? false : new Date(at).toISOString();
}

export async function createKey(actor: Actor, input: Record<string, unknown>): Promise<{ ok: true; key: string; id: string } | Fail> {
  const name = keyName(input.name);
  const expiresAt = expiry(input.expiresAt);
  if (!name || expiresAt === false) return fail('invalid-request', 400);
  return tx(async (client) => {
    const created = await createAccessKey(client, { name, createdBy: actor.session.userId, expiresAt });
    await audit({ type: 'key.created', outcome: 'success', ...ev(actor), metadata: { keyId: created.id, keyName: name } }, client);
    return { ok: true, key: created.key, id: created.id };
  });
}

async function lockKey(client: Queryable, id: unknown) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) return null;
  return txOne<{ id: string; name: string; revoked_at: string | null; expires_at: string | null }>(
    client,
    'SELECT id, name, revoked_at, expires_at FROM staff_auth.access_keys WHERE id = $1 FOR UPDATE',
    [id],
  );
}

/** Replaces a key: the new key is shown once, the old one stops working, unused grants from it are voided; sessions continue. */
export async function rotateKey(actor: Actor, id: unknown): Promise<{ ok: true; key: string; id: string } | Fail> {
  return tx(async (client) => {
    const key = await lockKey(client, id);
    if (!key || key.revoked_at) return fail('not-found', 404);
    const created = await createAccessKey(client, { name: key.name, createdBy: actor.session.userId, rotatedFrom: key.id, expiresAt: key.expires_at });
    await client.query(`UPDATE staff_auth.access_keys SET revoked_at = now(), revoked_by = $2, revoked_reason = 'rotated' WHERE id = $1`, [key.id, actor.session.userId]);
    await client.query('UPDATE staff_auth.gate_grants SET revoked_at = now() WHERE key_id = $1 AND consumed_at IS NULL AND revoked_at IS NULL', [key.id]);
    await audit({ type: 'key.rotated', outcome: 'success', ...ev(actor), metadata: { keyId: created.id, keyName: key.name, reason: `replaces ${key.id}` } }, client);
    return { ok: true, key: created.key, id: created.id };
  });
}

/** Withdraws a key after suspected exposure: also ends grants, challenges and sessions that came through it. */
export async function revokeKey(actor: Actor, id: unknown, reason: unknown): Promise<Done | Fail> {
  const why = typeof reason === 'string' ? reason.trim().slice(0, 200) : '';
  if (why.length < 4) return fail('reason-required', 400);
  return tx(async (client) => {
    const active = (await client.query<{ id: string }>('SELECT id FROM staff_auth.access_keys WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now()) FOR UPDATE')).rows;
    const key = await lockKey(client, id);
    if (!key || key.revoked_at) return fail('not-found', 404);
    if (active.length <= 1 && active.some((k) => k.id === key.id)) return fail('last-key', 409);
    await client.query('UPDATE staff_auth.access_keys SET revoked_at = now(), revoked_by = $2, revoked_reason = $3 WHERE id = $1', [key.id, actor.session.userId, why]);
    await client.query('UPDATE staff_auth.gate_grants SET revoked_at = now() WHERE key_id = $1 AND consumed_at IS NULL AND revoked_at IS NULL', [key.id]);
    await client.query('UPDATE staff_auth.challenges SET revoked_at = now() WHERE key_id = $1 AND consumed_at IS NULL AND revoked_at IS NULL', [key.id]);
    const result = await client.query(
      `UPDATE staff_auth.sessions SET revoked_at = now(), revoked_reason = 'key-revoked' WHERE key_id = $1 AND revoked_at IS NULL AND id <> $2`,
      [key.id, actor.session.id],
    );
    await audit({ type: 'key.revoked', outcome: 'success', ...ev(actor), metadata: { keyId: key.id, keyName: key.name, reason: why, sessions: result.rowCount ?? 0 } }, client);
    return { ok: true };
  });
}
