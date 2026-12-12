/**
 * Staff sign-in and recovery flows: gate → password → MFA (or first-time enrollment) → session, plus re-authentication,
 * forgotten passwords, password reset and invitation acceptance. Each flow returns a result object; HTTP details,
 * cookies and email sending after the response live in the route handlers.
 */
import { audit, emailDomain } from './audit';
import type { ClientInfo } from './client';
import { randomToken, tokenDigest } from './crypto';
import { tx, txOne, type Queryable } from './db';
import { accountLink, bootstrapEmail, noticeEmail, resetEmail, type EmailMessage } from './email';
import { consumeGrant, createAccessKey, findActiveKey, issueGrant, lockGrant } from './gate';
import { clearMfa, issueRecoveryCodes, mfaRequired, openPending, sealPending, sealTotp, useRecoveryCode, useTotp } from './mfa';
import { checkPasswordLocally, hashPassword, isBreached, verifyPassword, PASSWORD_MAX, type PasswordProblem } from './password';
import { bucket, clear, hit, LIMITS, refund } from './rateLimit';
import type { Role } from './rbac';
import { CHALLENGE_SECONDS, createSession, ENROLL_SECONDS, markFresh, revokeUserSessions, type StaffSession } from './sessions';
import { formatSecret, matchTotp, newTotpSecret, totpQrSvg } from './totp';

export type Fail = { ok: false; error: string; status: number; retryAfterSeconds?: number; remainingAttempts?: number; problem?: PasswordProblem };
export const fail = (error: string, status: number, extra: Partial<Fail> = {}): Fail => ({ ok: false, error, status, ...extra });

export interface UserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: 'invited' | 'active' | 'suspended' | 'archived';
  mfa_required: boolean;
  password_hash: string | null;
  totp_secret_enc: string | null;
  totp_enabled_at: string | null;
  totp_pending_enc: string | null;
  totp_pending_at: string | null;
}

const USER_COLUMNS = 'id, email, name, role, status, mfa_required, password_hash, totp_secret_enc, totp_enabled_at, totp_pending_enc, totp_pending_at';

export async function userById(client: Queryable, id: string, lock = false): Promise<UserRow | null> {
  return txOne<UserRow>(client, `SELECT ${USER_COLUMNS} FROM staff_auth.users WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [id]);
}

async function userByEmail(client: Queryable, email: string): Promise<UserRow | null> {
  return txOne<UserRow>(client, `SELECT ${USER_COLUMNS} FROM staff_auth.users WHERE email = $1`, [email]);
}

export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const email = input.trim().toLowerCase();
  return email.length >= 3 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

/** Full password policy: local rules first (cheap), then the private breach check. */
export async function checkNewPassword(password: string, context: string[], info: ClientInfo, userId?: string): Promise<PasswordProblem | null> {
  const local = checkPasswordLocally(password, context);
  if (local) return local;
  const breached = await isBreached(password);
  if (breached === 'unavailable') {
    await audit({ type: 'password.breach-check-unavailable', outcome: 'info', targetId: userId, ipMasked: info.ipMasked, agent: info.agent });
    return null;
  }
  return breached ? 'breached' : null;
}

// ─── Gate ──────────────────────────────────────────────────────────────────────

export async function redeemKey(key: string, info: ClientInfo): Promise<{ ok: true; grant: string } | Fail> {
  const gateBucket = bucket('gate-ip', info.ip);
  const limit = await hit(gateBucket, LIMITS.gateIp);
  if (!limit.allowed) {
    await audit({ type: 'gate.limited', outcome: 'failure', ipMasked: info.ipMasked, agent: info.agent });
    return fail('locked', 429, { retryAfterSeconds: limit.retryAfterSeconds });
  }
  const keyId = await findActiveKey(key);
  if (!keyId) {
    await audit({ type: 'gate.rejected', outcome: 'failure', ipMasked: info.ipMasked, agent: info.agent });
    return fail('invalid-key', 401);
  }
  await refund(gateBucket);
  await audit({ type: 'gate.accepted', outcome: 'success', ipMasked: info.ipMasked, agent: info.agent, metadata: { keyId } });
  return { ok: true, grant: await issueGrant(keyId) };
}

// ─── Password step ─────────────────────────────────────────────────────────────

export type SigninResult =
  | { ok: true; next: 'mfa' | 'enroll'; challenge: string }
  | { ok: true; next: 'done'; session: string }
  | Fail;

async function openChallenge(client: Queryable, userId: string, keyId: string | null, kind: 'mfa' | 'enroll'): Promise<string> {
  const token = randomToken(32);
  await client.query('UPDATE staff_auth.challenges SET revoked_at = now() WHERE user_id = $1 AND consumed_at IS NULL AND revoked_at IS NULL', [userId]);
  await client.query(
    `INSERT INTO staff_auth.challenges (token_hash, user_id, key_id, kind, expires_at) VALUES ($1, $2, $3, $4, now() + make_interval(secs => $5))`,
    [tokenDigest(token), userId, keyId, kind, kind === 'enroll' ? ENROLL_SECONDS : CHALLENGE_SECONDS],
  );
  return token;
}

export async function signIn(input: { grant: string | undefined; email: unknown; password: unknown; info: ClientInfo }): Promise<SigninResult> {
  const { info } = input;
  const email = normalizeEmail(input.email);
  const password = typeof input.password === 'string' && input.password.length <= PASSWORD_MAX * 4 ? input.password : null;
  if (!email || !password) return fail('invalid-request', 400);

  const ipBucket = bucket('signin-ip', info.ip);
  const ipLimit = await hit(ipBucket, LIMITS.signinIp);
  const accountLimit = await hit(bucket('signin-account', email), LIMITS.signinAccount);
  if (!ipLimit.allowed || !accountLimit.allowed) {
    await audit({ type: 'signin.limited', outcome: 'failure', ipMasked: info.ipMasked, agent: info.agent, metadata: { emailDomain: emailDomain(email) } });
    return fail('locked', 429, { retryAfterSeconds: Math.max(ipLimit.allowed ? 0 : ipLimit.retryAfterSeconds, accountLimit.allowed ? 0 : accountLimit.retryAfterSeconds) });
  }

  const result = await tx<SigninResult>(async (client) => {
    const grant = await lockGrant(client, input.grant);
    if (!grant) return fail('gate-required', 401);
    const user = await userByEmail(client, email);
    // Always run Argon2 (against a dummy hash for unknown accounts) so timing does not reveal which emails exist.
    const valid = await verifyPassword(user?.password_hash ?? null, password);
    if (!valid || !user || user.status !== 'active') {
      await audit(
        {
          type: valid && user ? 'signin.blocked' : 'signin.failure',
          outcome: 'failure',
          targetId: user?.id,
          ipMasked: info.ipMasked,
          agent: info.agent,
          metadata: { reason: !user ? 'unknown-account' : !valid ? 'wrong-password' : `status-${user.status}`, emailDomain: emailDomain(email) },
        },
        client,
      );
      return fail('invalid-credentials', 401, { remainingAttempts: Math.max(0, 5 - grant.attempts) });
    }
    await consumeGrant(client, grant.id);
    if (user.totp_enabled_at) return { ok: true, next: 'mfa', challenge: await openChallenge(client, user.id, grant.keyId, 'mfa') };
    if (await mfaRequired(client, user)) return { ok: true, next: 'enroll', challenge: await openChallenge(client, user.id, grant.keyId, 'enroll') };
    const session = await createSession(client, { userId: user.id, keyId: grant.keyId, mfaVerified: false, info });
    await audit({ type: 'signin.success', outcome: 'success', actorId: user.id, targetId: user.id, ipMasked: info.ipMasked, agent: info.agent, metadata: { method: 'password' } }, client);
    return { ok: true, next: 'done', session };
  });
  if (result.ok) {
    await clear(bucket('signin-account', email));
    await refund(ipBucket);
  }
  return result;
}

// ─── MFA challenge ─────────────────────────────────────────────────────────────

const CHALLENGE_MAX_ATTEMPTS = 5;

async function lockChallenge(client: Queryable, token: string | undefined, kind: 'mfa' | 'enroll', countAttempt: boolean) {
  if (!token || token.length > 100) return null;
  const row = await txOne<{ id: string; user_id: string; key_id: string | null; attempts: number }>(
    client,
    `SELECT id, user_id, key_id, attempts FROM staff_auth.challenges
      WHERE token_hash = $1 AND kind = $2 AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at > now() FOR UPDATE`,
    [tokenDigest(token), kind],
  );
  if (!row || row.attempts >= CHALLENGE_MAX_ATTEMPTS) return null;
  if (countAttempt) await client.query('UPDATE staff_auth.challenges SET attempts = attempts + 1 WHERE id = $1', [row.id]);
  return { ...row, attempts: row.attempts + (countAttempt ? 1 : 0) };
}

export interface MfaOutcome {
  ok: true;
  session: string;
  notice?: EmailMessage;
}

export async function verifyMfa(input: { challenge: string | undefined; code: unknown; method: unknown; info: ClientInfo }): Promise<MfaOutcome | Fail> {
  const { info } = input;
  const code = typeof input.code === 'string' && input.code.length <= 40 ? input.code : null;
  const method = input.method === 'recovery' ? 'recovery' : 'totp';
  if (!code) return fail('invalid-request', 400);
  return tx(async (client) => {
    const challenge = await lockChallenge(client, input.challenge, 'mfa', true);
    if (!challenge) return fail('challenge-expired', 401);
    const user = await userById(client, challenge.user_id, true);
    if (!user || user.status !== 'active' || !user.totp_enabled_at) return fail('challenge-expired', 401);
    let left: number | null = null;
    const valid = method === 'totp' ? await useTotp(client, user, code) : (left = await useRecoveryCode(client, user.id, code)) !== null;
    if (!valid) {
      await audit({ type: 'mfa.failure', outcome: 'failure', targetId: user.id, ipMasked: info.ipMasked, agent: info.agent, metadata: { method } }, client);
      return fail('invalid-code', 401, { remainingAttempts: CHALLENGE_MAX_ATTEMPTS - challenge.attempts });
    }
    await client.query('UPDATE staff_auth.challenges SET consumed_at = now() WHERE id = $1', [challenge.id]);
    const session = await createSession(client, { userId: user.id, keyId: challenge.key_id, mfaVerified: true, info });
    await audit({ type: 'signin.success', outcome: 'success', actorId: user.id, targetId: user.id, ipMasked: info.ipMasked, agent: info.agent, metadata: { method } }, client);
    if (method === 'recovery') {
      await audit({ type: 'mfa.recovery-used', outcome: 'info', actorId: user.id, targetId: user.id, ipMasked: info.ipMasked, agent: info.agent, metadata: { remaining: left } }, client);
      return {
        ok: true,
        session,
        notice: noticeEmail('mfa-changed', user.email, user.name, 'A recovery code was used to sign in', [
          `A recovery code was used to sign in to your newsroom account. You have ${left} unused recovery code${left === 1 ? '' : 's'} left.`,
          'If you have lost your authenticator, set it up again and generate new recovery codes from your account page.',
        ]),
      };
    }
    return { ok: true, session };
  });
}

// ─── Enrollment (first sign-in, or from the account page) ─────────────────────

export type EnrollSubject = { challenge: string | undefined } | { session: StaffSession };

async function enrollUser(client: Queryable, subject: EnrollSubject, countAttempt: boolean) {
  if ('session' in subject) {
    if (!subject.session.fresh) return { error: fail('reauth-required', 403) };
    const user = await userById(client, subject.session.userId, true);
    return user && user.status === 'active' ? { user, challenge: null } : { error: fail('not-found', 404) };
  }
  const challenge = await lockChallenge(client, subject.challenge, 'enroll', countAttempt);
  if (!challenge) return { error: fail('challenge-expired', 401) };
  const user = await userById(client, challenge.user_id, true);
  if (!user || user.status !== 'active') return { error: fail('challenge-expired', 401) };
  return { user, challenge };
}

export async function startEnrollment(subject: EnrollSubject): Promise<{ ok: true; qrSvg: string; secret: string; email: string } | Fail> {
  return tx(async (client) => {
    const found = await enrollUser(client, subject, false);
    if ('error' in found) return found.error!;
    const { user } = found;
    const secret = newTotpSecret();
    await client.query('UPDATE staff_auth.users SET totp_pending_enc = $2, totp_pending_at = now() WHERE id = $1', [user.id, sealPending(user.id, secret)]);
    return { ok: true, qrSvg: await totpQrSvg(secret, user.email), secret: formatSecret(secret), email: user.email };
  });
}

export async function confirmEnrollment(
  subject: EnrollSubject,
  code: unknown,
  info: ClientInfo,
): Promise<{ ok: true; recoveryCodes: string[]; session?: string; notice: EmailMessage } | Fail> {
  if (typeof code !== 'string' || code.length > 20) return fail('invalid-request', 400);
  return tx(async (client) => {
    const found = await enrollUser(client, subject, true);
    if ('error' in found) return found.error!;
    const { user, challenge } = found;
    const pendingFresh = user.totp_pending_at && Date.now() - new Date(user.totp_pending_at).getTime() < ENROLL_SECONDS * 1000;
    if (!user.totp_pending_enc || !pendingFresh) return fail('enrollment-expired', 409);
    let secret: string;
    try {
      secret = openPending(user.id, user.totp_pending_enc);
    } catch {
      return fail('enrollment-expired', 409);
    }
    const step = matchTotp(secret, user.email, code);
    if (step === null) {
      await audit({ type: 'mfa.failure', outcome: 'failure', targetId: user.id, ipMasked: info.ipMasked, agent: info.agent, metadata: { method: 'enroll' } }, client);
      return fail('invalid-code', 401);
    }
    await client.query(
      `UPDATE staff_auth.users SET totp_secret_enc = $2, totp_enabled_at = now(), totp_last_step = $3, totp_pending_enc = NULL,
              totp_pending_at = NULL, updated_at = now() WHERE id = $1`,
      [user.id, sealTotp(user.id, secret), step],
    );
    const recoveryCodes = await issueRecoveryCodes(client, user.id);
    const replaced = Boolean(user.totp_enabled_at);
    await audit({ type: 'mfa.enrolled', outcome: 'success', actorId: user.id, targetId: user.id, ipMasked: info.ipMasked, agent: info.agent, metadata: { kind: replaced ? 'device-change' : 'new' } }, client);
    const notice = noticeEmail('mfa-changed', user.email, user.name, 'Two-step verification was set up', [
      replaced
        ? 'Your newsroom account is now linked to a new authenticator app. The previous authenticator and recovery codes no longer work.'
        : 'Google Authenticator (two-step verification) is now set up for your newsroom account, and ten recovery codes were created.',
    ]);
    if (!challenge) return { ok: true, recoveryCodes, notice };
    await client.query('UPDATE staff_auth.challenges SET consumed_at = now() WHERE id = $1', [challenge.id]);
    const session = await createSession(client, { userId: user.id, keyId: challenge.key_id, mfaVerified: true, info });
    await audit({ type: 'signin.success', outcome: 'success', actorId: user.id, targetId: user.id, ipMasked: info.ipMasked, agent: info.agent, metadata: { method: 'enroll' } }, client);
    return { ok: true, recoveryCodes, session, notice };
  });
}

// ─── Re-authentication for sensitive actions ──────────────────────────────────

export async function reauthenticate(session: StaffSession, input: { password: unknown; code: unknown; method: unknown }, info: ClientInfo): Promise<{ ok: true } | Fail> {
  const password = typeof input.password === 'string' && input.password.length <= PASSWORD_MAX * 4 ? input.password : null;
  if (!password) return fail('invalid-request', 400);
  const limit = await hit(bucket('reauth', session.userId), LIMITS.reauthAccount);
  if (!limit.allowed) return fail('locked', 429, { retryAfterSeconds: limit.retryAfterSeconds });
  const result = await tx<{ ok: true } | Fail>(async (client) => {
    const user = await userById(client, session.userId, true);
    if (!user || user.status !== 'active') return fail('session-expired', 401);
    let valid = await verifyPassword(user.password_hash, password);
    if (valid && user.totp_enabled_at) {
      const code = typeof input.code === 'string' && input.code.length <= 40 ? input.code : '';
      valid = input.method === 'recovery' ? (await useRecoveryCode(client, user.id, code)) !== null : await useTotp(client, user, code);
    }
    await audit({ type: valid ? 'session.reauth' : 'session.reauth-failed', outcome: valid ? 'success' : 'failure', actorId: user.id, targetId: user.id, ipMasked: info.ipMasked, agent: info.agent }, client);
    return valid ? { ok: true } : fail('invalid-credentials', 401);
  });
  if (result.ok) {
    await markFresh(session.id);
    await clear(bucket('reauth', session.userId));
  }
  return result;
}

// ─── Forgotten password ───────────────────────────────────────────────────────

export const RESET_SECONDS = 15 * 60;
export const INVITE_SECONDS = 72 * 60 * 60;
export const BOOTSTRAP_SECONDS = 24 * 60 * 60;

/** Creates a reset link for an active account (revoking earlier ones). Shared by "forgot password" and admin-sent links. */
export async function createResetToken(client: Queryable, userId: string, createdBy: string | null): Promise<string> {
  await client.query(`UPDATE staff_auth.tokens SET revoked_at = now() WHERE user_id = $1 AND purpose = 'reset' AND consumed_at IS NULL AND revoked_at IS NULL`, [userId]);
  const token = randomToken(32);
  await client.query(
    `INSERT INTO staff_auth.tokens (purpose, token_hash, user_id, created_by, expires_at) VALUES ('reset', $1, $2, $3, now() + make_interval(secs => $4))`,
    [tokenDigest(token), userId, createdBy, RESET_SECONDS],
  );
  return token;
}

/** Always answers the same way whether or not the account exists; the email (if any) is sent after the response. */
export async function forgotPassword(input: { grant: string | undefined; email: unknown; info: ClientInfo }): Promise<{ ok: true; email?: EmailMessage; userId?: string } | Fail> {
  const { info } = input;
  const email = normalizeEmail(input.email);
  if (!email) return fail('invalid-request', 400);
  const ipLimit = await hit(bucket('forgot-ip', info.ip), LIMITS.forgotIp);
  if (!ipLimit.allowed) return fail('locked', 429, { retryAfterSeconds: ipLimit.retryAfterSeconds });
  return tx(async (client) => {
    const grant = await lockGrant(client, input.grant);
    if (!grant) return fail('gate-required', 401);
    const user = await userByEmail(client, email);
    if (!user || user.status !== 'active' || !user.password_hash) {
      await audit({ type: 'password.reset-requested', outcome: 'info', targetId: user?.id, ipMasked: info.ipMasked, agent: info.agent, metadata: { reason: user ? `status-${user.status}` : 'unknown-account', emailDomain: emailDomain(email) } }, client);
      return { ok: true };
    }
    const accountLimit = await hit(bucket('forgot-account', user.id), LIMITS.forgotAccount);
    if (!accountLimit.allowed) {
      await audit({ type: 'password.reset-requested', outcome: 'failure', targetId: user.id, ipMasked: info.ipMasked, agent: info.agent, metadata: { reason: 'cooldown' } }, client);
      return { ok: true };
    }
    const token = await createResetToken(client, user.id, null);
    await audit({ type: 'password.reset-requested', outcome: 'success', targetId: user.id, ipMasked: info.ipMasked, agent: info.agent }, client);
    return { ok: true, email: resetEmail(user.email, user.name, accountLink('reset', token)), userId: user.id };
  });
}

// ─── Public token pages (reset and invitation) ────────────────────────────────

interface TokenRow {
  id: string;
  user_id: string;
  bootstrap: boolean;
}

async function lockToken(client: Queryable, token: unknown, purpose: 'reset' | 'invite'): Promise<TokenRow | null> {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  return txOne<TokenRow>(
    client,
    `SELECT id, user_id, bootstrap FROM staff_auth.tokens
      WHERE token_hash = $1 AND purpose = $2 AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at > now() FOR UPDATE`,
    [tokenDigest(token), purpose],
  );
}

export async function publicLimit(info: ClientInfo): Promise<Fail | null> {
  const limit = await hit(bucket('public-ip', info.ip), LIMITS.publicIp);
  return limit.allowed ? null : fail('locked', 429, { retryAfterSeconds: limit.retryAfterSeconds });
}

/** Lets the reset page say early that a link is no longer valid. Read-only: opening or checking never consumes it. */
export async function checkResetToken(token: unknown, info: ClientInfo): Promise<{ ok: true; valid: boolean } | Fail> {
  const limited = await publicLimit(info);
  if (limited) return limited;
  return tx(async (client) => {
    const row = await lockToken(client, token, 'reset');
    if (!row) return { ok: true, valid: false };
    const user = await userById(client, row.user_id);
    return { ok: true, valid: user?.status === 'active' };
  });
}

export async function resetPassword(input: { token: unknown; password: unknown; info: ClientInfo }): Promise<{ ok: true; notice: EmailMessage } | Fail> {
  const { info } = input;
  const limited = await publicLimit(info);
  if (limited) return limited;
  if (typeof input.password !== 'string') return fail('invalid-request', 400);
  const password = input.password;
  const early = checkPasswordLocally(password);
  if (early) return fail('weak-password', 400, { problem: early });

  // Look up the account's details for the policy check without holding locks during the breach-check request.
  const peek = await tx(async (client) => {
    const row = await lockToken(client, input.token, 'reset');
    return row ? userById(client, row.user_id) : null;
  });
  if (!peek || peek.status !== 'active') return fail('invalid-link', 410);
  const problem = await checkNewPassword(password, [peek.email, peek.name], info, peek.id);
  if (problem) return fail('weak-password', 400, { problem });
  const hash = await hashPassword(password);

  return tx(async (client) => {
    const row = await lockToken(client, input.token, 'reset');
    if (!row) return fail('invalid-link', 410);
    const user = await userById(client, row.user_id, true);
    await client.query('UPDATE staff_auth.tokens SET consumed_at = now() WHERE id = $1', [row.id]);
    // Suspended and archived accounts stay closed: a reset link never reactivates them.
    if (!user || user.status !== 'active') return fail('invalid-link', 410);
    await client.query('UPDATE staff_auth.users SET password_hash = $2, password_changed_at = now(), updated_at = now() WHERE id = $1', [user.id, hash]);
    await client.query(`UPDATE staff_auth.tokens SET revoked_at = now() WHERE user_id = $1 AND purpose = 'reset' AND consumed_at IS NULL AND revoked_at IS NULL`, [user.id]);
    const sessions = await revokeUserSessions(client, user.id, 'password-reset');
    await audit({ type: 'password.reset', outcome: 'success', actorId: user.id, targetId: user.id, ipMasked: info.ipMasked, agent: info.agent, metadata: { sessions } }, client);
    return {
      ok: true,
      notice: noticeEmail('password-changed', user.email, user.name, 'Your newsroom password was changed', [
        'The password for your newsroom account was just reset, and every signed-in session was signed out.',
        'Your authenticator app and recovery codes were not changed.',
      ]),
    };
  });
}

export async function inviteInfo(token: unknown, info: ClientInfo): Promise<{ ok: true; valid: false } | { ok: true; valid: true; email: string; name: string; role: Role; bootstrap: boolean } | Fail> {
  const limited = await publicLimit(info);
  if (limited) return limited;
  return tx(async (client) => {
    const row = await lockToken(client, token, 'invite');
    const user = row ? await userById(client, row.user_id) : null;
    if (!row || !user || user.status !== 'invited') return { ok: true, valid: false } as const;
    return { ok: true, valid: true, email: user.email, name: user.name, role: user.role, bootstrap: row.bootstrap } as const;
  });
}

export async function acceptInvite(input: { token: unknown; password: unknown; staffKey: unknown; info: ClientInfo }): Promise<{ ok: true; staffKey?: string } | Fail> {
  const { info } = input;
  const limited = await publicLimit(info);
  if (limited) return limited;
  if (typeof input.password !== 'string') return fail('invalid-request', 400);
  const password = input.password;
  const early = checkPasswordLocally(password);
  if (early) return fail('weak-password', 400, { problem: early });

  const peek = await tx(async (client) => {
    const row = await lockToken(client, input.token, 'invite');
    const user = row ? await userById(client, row.user_id) : null;
    return row && user ? { row, user } : null;
  });
  if (!peek || peek.user.status !== 'invited') return fail('invalid-link', 410);
  if (!peek.row.bootstrap) {
    // Invitations need the Staff Access Key as well, so an intercepted email alone cannot create an account.
    const keyId = typeof input.staffKey === 'string' ? await findActiveKey(input.staffKey) : null;
    if (!keyId) {
      await audit({ type: 'gate.rejected', outcome: 'failure', targetId: peek.user.id, ipMasked: info.ipMasked, agent: info.agent, metadata: { reason: 'invite-acceptance' } });
      return fail('invalid-key', 401);
    }
  }
  const problem = await checkNewPassword(password, [peek.user.email, peek.user.name], info, peek.user.id);
  if (problem) return fail('weak-password', 400, { problem });
  const hash = await hashPassword(password);

  return tx(async (client) => {
    const row = await lockToken(client, input.token, 'invite');
    if (!row) return fail('invalid-link', 410);
    const user = await userById(client, row.user_id, true);
    if (!user || user.status !== 'invited') return fail('invalid-link', 410);
    if (row.bootstrap) {
      const owners = await txOne<{ n: number }>(client, `SELECT count(*)::int AS n FROM staff_auth.users WHERE role = 'SUPER_ADMIN' AND status = 'active'`);
      if ((owners?.n ?? 0) > 0) return fail('invalid-link', 410);
    }
    await client.query(
      `UPDATE staff_auth.users SET password_hash = $2, password_changed_at = now(), email_verified_at = now(), status = 'active', updated_at = now() WHERE id = $1`,
      [user.id, hash],
    );
    await client.query('UPDATE staff_auth.tokens SET consumed_at = now() WHERE id = $1', [row.id]);
    await client.query(`UPDATE staff_auth.tokens SET revoked_at = now() WHERE user_id = $1 AND purpose = 'invite' AND consumed_at IS NULL AND revoked_at IS NULL`, [user.id]);
    await clearMfa(client, user.id);
    await audit({ type: 'invite.accepted', outcome: 'success', actorId: user.id, targetId: user.id, ipMasked: info.ipMasked, agent: info.agent, metadata: { role: user.role, bootstrap: row.bootstrap } }, client);
    if (!row.bootstrap) return { ok: true };
    // The owner's first sign-in needs a Staff Access Key: create it now and show it exactly once.
    const keys = await txOne<{ n: number }>(client, 'SELECT count(*)::int AS n FROM staff_auth.access_keys WHERE revoked_at IS NULL');
    if ((keys?.n ?? 0) > 0) return { ok: true };
    const created = await createAccessKey(client, { name: 'Primary staff key', createdBy: user.id });
    await audit({ type: 'key.created', outcome: 'success', actorId: user.id, metadata: { keyId: created.id, keyName: 'Primary staff key', reason: 'owner-bootstrap' } }, client);
    await audit({ type: 'owner.bootstrap', outcome: 'success', actorId: user.id, targetId: user.id, ipMasked: info.ipMasked, agent: info.agent }, client);
    return { ok: true, staffKey: created.key };
  });
}

/** Offline owner bootstrap (scripts/staff-admin.ts): refuses when an active Super Admin already exists. */
export async function createBootstrapInvite(email: string, name: string): Promise<{ token: string; userId: string; email: EmailMessage }> {
  return tx(async (client) => {
    const owners = await txOne<{ n: number }>(client, `SELECT count(*)::int AS n FROM staff_auth.users WHERE role = 'SUPER_ADMIN' AND status = 'active'`);
    if ((owners?.n ?? 0) > 0) throw new Error('An active Super Admin already exists; use the staff screen or recover-owner instead.');
    const existing = await txOne<{ id: string; status: string }>(client, 'SELECT id, status FROM staff_auth.users WHERE email = $1 FOR UPDATE', [email]);
    let userId: string;
    if (existing) {
      if (existing.status === 'archived') throw new Error('That account is archived.');
      await client.query(`UPDATE staff_auth.users SET role = 'SUPER_ADMIN', status = 'invited', name = $2, updated_at = now() WHERE id = $1`, [existing.id, name]);
      userId = existing.id;
    } else {
      userId = (await txOne<{ id: string }>(client, `INSERT INTO staff_auth.users (email, name, role, status) VALUES ($1, $2, 'SUPER_ADMIN', 'invited') RETURNING id`, [email, name]))!.id;
    }
    await client.query(`UPDATE staff_auth.tokens SET revoked_at = now() WHERE user_id = $1 AND purpose = 'invite' AND consumed_at IS NULL AND revoked_at IS NULL`, [userId]);
    const token = randomToken(32);
    await client.query(
      `INSERT INTO staff_auth.tokens (purpose, token_hash, user_id, bootstrap, expires_at) VALUES ('invite', $1, $2, true, now() + make_interval(secs => $3))`,
      [tokenDigest(token), userId, BOOTSTRAP_SECONDS],
    );
    await audit({ type: 'invite.sent', outcome: 'success', targetId: userId, metadata: { role: 'SUPER_ADMIN', bootstrap: true, reason: 'offline-bootstrap' } }, client);
    return { token, userId, email: bootstrapEmail(email, name, accountLink('invite', token)) };
  });
}
