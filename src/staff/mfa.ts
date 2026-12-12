/**
 * MFA factor checks. TOTP secrets are stored AES-256-GCM-encrypted (MFA_ENCRYPTION_KEY, bound to the user id).
 * Accepted codes cannot be replayed: the matched time step is recorded with a conditional UPDATE, so two concurrent
 * requests with the same code cannot both succeed. Recovery codes are stored as keyed one-way digests and consumed with
 * `UPDATE … WHERE used_at IS NULL RETURNING`, which only one request can win.
 */
import { decryptSecret, encryptSecret, generateRecoveryCode, keyedDigest, normalizeCode } from './crypto';
import { staffConfig } from './config';
import { txOne, type Queryable } from './db';
import { roleRequiresMfa, type Role } from './rbac';
import { matchTotp } from './totp';

export const RECOVERY_CODE_COUNT = 10;

export const sealTotp = (userId: string, secret: string) => encryptSecret(staffConfig().mfaKey, secret, `totp:${userId}`);
export const openTotp = (userId: string, sealed: string) => decryptSecret(staffConfig().mfaKey, sealed, `totp:${userId}`);
export const sealPending = (userId: string, secret: string) => encryptSecret(staffConfig().mfaKey, secret, `totp-pending:${userId}`);
export const openPending = (userId: string, sealed: string) => decryptSecret(staffConfig().mfaKey, sealed, `totp-pending:${userId}`);

function recoveryDigest(userId: string, code: string): Buffer {
  return keyedDigest(staffConfig().pepper, `recovery-code:${userId}`, normalizeCode(code));
}

export async function requireMfaForAll(client: Queryable): Promise<boolean> {
  const row = await txOne<{ require_mfa_all: boolean }>(client, 'SELECT require_mfa_all FROM staff_auth.settings WHERE id = 1');
  return Boolean(row?.require_mfa_all);
}

export async function mfaRequired(client: Queryable, user: { role: Role; mfa_required: boolean }): Promise<boolean> {
  return roleRequiresMfa(user.role) || user.mfa_required || (await requireMfaForAll(client));
}

/** Verifies a TOTP code against the enrolled secret and records its time step so it can never be accepted again. */
export async function useTotp(client: Queryable, user: { id: string; email: string; totp_secret_enc: string | null }, code: string): Promise<boolean> {
  if (!user.totp_secret_enc) return false;
  let secret: string;
  try {
    secret = openTotp(user.id, user.totp_secret_enc);
  } catch {
    return false;
  }
  const step = matchTotp(secret, user.email, code);
  if (step === null) return false;
  const row = await txOne(
    client,
    `UPDATE staff_auth.users SET totp_last_step = $2 WHERE id = $1 AND (totp_last_step IS NULL OR totp_last_step < $2) RETURNING id`,
    [user.id, step],
  );
  return Boolean(row);
}

/** Consumes one unused recovery code. Returns the number left, or null if the code is not valid. */
export async function useRecoveryCode(client: Queryable, userId: string, code: string): Promise<number | null> {
  const normalized = normalizeCode(code);
  if (normalized.length !== 12) return null;
  const used = await txOne(
    client,
    `UPDATE staff_auth.recovery_codes SET used_at = now() WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL RETURNING id`,
    [userId, recoveryDigest(userId, normalized)],
  );
  if (!used) return null;
  const left = await txOne<{ n: number }>(client, 'SELECT count(*)::int AS n FROM staff_auth.recovery_codes WHERE user_id = $1 AND used_at IS NULL', [userId]);
  return left?.n ?? 0;
}

/** Replaces all recovery codes; the plaintext list is returned once for display and never stored. */
export async function issueRecoveryCodes(client: Queryable, userId: string): Promise<string[]> {
  await client.query('DELETE FROM staff_auth.recovery_codes WHERE user_id = $1', [userId]);
  const codes = new Set<string>();
  while (codes.size < RECOVERY_CODE_COUNT) codes.add(generateRecoveryCode());
  for (const code of codes) {
    await client.query('INSERT INTO staff_auth.recovery_codes (user_id, code_hash) VALUES ($1, $2)', [userId, recoveryDigest(userId, code)]);
  }
  return [...codes];
}

export async function clearMfa(client: Queryable, userId: string): Promise<void> {
  await client.query(
    `UPDATE staff_auth.users SET totp_secret_enc = NULL, totp_enabled_at = NULL, totp_last_step = NULL, totp_pending_enc = NULL,
            totp_pending_at = NULL, updated_at = now() WHERE id = $1`,
    [userId],
  );
  await client.query('DELETE FROM staff_auth.recovery_codes WHERE user_id = $1', [userId]);
}
