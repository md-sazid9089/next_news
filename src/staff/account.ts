/** Self-service account security: password change, recovery codes, removing MFA (where optional) and own sessions. */
import { audit } from './audit';
import type { ClientInfo } from './client';
import { tx } from './db';
import { noticeEmail, type EmailMessage } from './email';
import { checkNewPassword, fail, userById, type Fail } from './flows';
import { clearMfa, issueRecoveryCodes, mfaRequired } from './mfa';
import { checkPasswordLocally, hashPassword, PASSWORD_MAX, verifyPassword } from './password';
import { revokeUserSessions, type StaffSession } from './sessions';

type Ctx = { session: StaffSession; info: ClientInfo };
const ev = ({ session, info }: Ctx) => ({ actorId: session.userId, targetId: session.userId, ipMasked: info.ipMasked, agent: info.agent });

export async function changePassword(ctx: Ctx, current: unknown, next: unknown): Promise<{ ok: true; notice: EmailMessage } | Fail> {
  if (!ctx.session.fresh) return fail('reauth-required', 403);
  if (typeof current !== 'string' || typeof next !== 'string' || current.length > PASSWORD_MAX * 4) return fail('invalid-request', 400);
  const early = checkPasswordLocally(next, [ctx.session.email, ctx.session.name]);
  if (early) return fail('weak-password', 400, { problem: early });
  const problem = await checkNewPassword(next, [ctx.session.email, ctx.session.name], ctx.info, ctx.session.userId);
  if (problem) return fail('weak-password', 400, { problem });
  const hash = await hashPassword(next);
  return tx(async (client) => {
    const user = await userById(client, ctx.session.userId, true);
    if (!user || user.status !== 'active') return fail('session-expired', 401);
    if (!(await verifyPassword(user.password_hash, current))) return fail('invalid-credentials', 401);
    await client.query('UPDATE staff_auth.users SET password_hash = $2, password_changed_at = now(), updated_at = now() WHERE id = $1', [user.id, hash]);
    await client.query(`UPDATE staff_auth.tokens SET revoked_at = now() WHERE user_id = $1 AND purpose = 'reset' AND consumed_at IS NULL AND revoked_at IS NULL`, [user.id]);
    const sessions = await revokeUserSessions(client, user.id, 'password-changed', ctx.session.id);
    await audit({ type: 'password.changed', outcome: 'success', ...ev(ctx), metadata: { sessions } }, client);
    return {
      ok: true,
      notice: noticeEmail('password-changed', user.email, user.name, 'Your newsroom password was changed', [
        'The password for your newsroom account was changed. Other signed-in sessions were signed out.',
      ]),
    };
  });
}

export async function regenerateRecoveryCodes(ctx: Ctx): Promise<{ ok: true; recoveryCodes: string[]; notice: EmailMessage } | Fail> {
  if (!ctx.session.fresh) return fail('reauth-required', 403);
  return tx(async (client) => {
    const user = await userById(client, ctx.session.userId, true);
    if (!user?.totp_enabled_at) return fail('mfa-not-enabled', 409);
    const recoveryCodes = await issueRecoveryCodes(client, user.id);
    await audit({ type: 'mfa.codes-regenerated', outcome: 'success', ...ev(ctx) }, client);
    return {
      ok: true,
      recoveryCodes,
      notice: noticeEmail('mfa-changed', user.email, user.name, 'New recovery codes were created', ['New recovery codes were created for your newsroom account. The previous codes no longer work.']),
    };
  });
}

export async function disableMfa(ctx: Ctx): Promise<{ ok: true; notice: EmailMessage } | Fail> {
  if (!ctx.session.fresh) return fail('reauth-required', 403);
  return tx(async (client) => {
    const user = await userById(client, ctx.session.userId, true);
    if (!user?.totp_enabled_at) return fail('mfa-not-enabled', 409);
    if (await mfaRequired(client, user)) return fail('mfa-required', 409);
    await clearMfa(client, user.id);
    await audit({ type: 'mfa.disabled', outcome: 'success', ...ev(ctx) }, client);
    return {
      ok: true,
      notice: noticeEmail('mfa-changed', user.email, user.name, 'Two-step verification was turned off', ['Two-step verification was turned off for your newsroom account.']),
    };
  });
}

export async function signOutOthers(ctx: Ctx): Promise<{ ok: true; sessions: number }> {
  return tx(async (client) => {
    const sessions = await revokeUserSessions(client, ctx.session.userId, 'signed-out-elsewhere', ctx.session.id);
    await audit({ type: 'session.revoked', outcome: 'success', ...ev(ctx), metadata: { sessions, reason: 'self-others' } }, client);
    return { ok: true, sessions };
  });
}
