/**
 * Staff Access Keys and gate grants. A key is shown once at creation and stored only as an HMAC-SHA-256 digest
 * (keyed with STAFF_KEY_PEPPER), so a database leak alone does not reveal or allow offline guessing of keys.
 * A correct key yields a gate grant: a random token valid for five minutes that permits a limited number of password
 * attempts and is consumed by the first successful sign-in. A grant authorises nothing else.
 */
import { generateStaffKey, keyedDigest, normalizeStaffKey, randomToken, tokenDigest } from './crypto';
import { staffConfig } from './config';
import { one, txOne, type Queryable } from './db';
import { GATE_SECONDS } from './sessions';

export const GRANT_MAX_ATTEMPTS = 5;

export function keyDigest(key: string): Buffer {
  return keyedDigest(staffConfig().pepper, 'staff-access-key', normalizeStaffKey(key));
}

export async function createAccessKey(
  client: Queryable,
  input: { name: string; createdBy: string | null; rotatedFrom?: string | null; expiresAt?: string | null },
): Promise<{ id: string; key: string }> {
  const key = generateStaffKey();
  const row = await txOne<{ id: string }>(
    client,
    `INSERT INTO staff_auth.access_keys (name, digest, created_by, rotated_from, expires_at) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [input.name, keyDigest(key), input.createdBy, input.rotatedFrom ?? null, input.expiresAt ?? null],
  );
  return { id: row!.id, key };
}

/** The id of the active key matching `candidate`, or null. */
export async function findActiveKey(candidate: string): Promise<string | null> {
  if (candidate.length < 8 || candidate.length > 100) return null;
  const row = await one<{ id: string }>(
    `UPDATE staff_auth.access_keys SET last_used_at = now()
      WHERE digest = $1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now()) RETURNING id`,
    [keyDigest(candidate)],
  );
  return row?.id ?? null;
}

export async function issueGrant(keyId: string): Promise<string> {
  const token = randomToken(32);
  await one(`INSERT INTO staff_auth.gate_grants (token_hash, key_id, expires_at) VALUES ($1, $2, now() + make_interval(secs => $3))`, [
    tokenDigest(token),
    keyId,
    GATE_SECONDS,
  ]);
  return token;
}

export interface LockedGrant {
  id: string;
  keyId: string;
  attempts: number;
}

/**
 * Locks a live grant for this transaction (concurrent requests with the same grant queue behind the row lock) and counts
 * the attempt. Returns null when the grant is unknown, expired, consumed, revoked, exhausted or its key was revoked.
 */
export async function lockGrant(client: Queryable, token: string | undefined): Promise<LockedGrant | null> {
  if (!token || token.length > 100) return null;
  const row = await txOne<{ id: string; key_id: string; attempts: number }>(
    client,
    `SELECT g.id, g.key_id, g.attempts FROM staff_auth.gate_grants g JOIN staff_auth.access_keys k ON k.id = g.key_id
      WHERE g.token_hash = $1 AND g.consumed_at IS NULL AND g.revoked_at IS NULL AND g.expires_at > now()
        AND k.revoked_at IS NULL AND (k.expires_at IS NULL OR k.expires_at > now())
      FOR UPDATE OF g`,
    [tokenDigest(token)],
  );
  if (!row || row.attempts >= GRANT_MAX_ATTEMPTS) return null;
  await client.query('UPDATE staff_auth.gate_grants SET attempts = attempts + 1 WHERE id = $1', [row.id]);
  return { id: row.id, keyId: row.key_id, attempts: row.attempts + 1 };
}

export async function consumeGrant(client: Queryable, grantId: string): Promise<void> {
  await client.query('UPDATE staff_auth.gate_grants SET consumed_at = now() WHERE id = $1', [grantId]);
}

/** Read-only check used by the sign-in page to decide which step to show. */
export async function grantIsLive(token: string | undefined): Promise<boolean> {
  if (!token || token.length > 100) return false;
  const row = await one(
    `SELECT 1 FROM staff_auth.gate_grants g JOIN staff_auth.access_keys k ON k.id = g.key_id
      WHERE g.token_hash = $1 AND g.consumed_at IS NULL AND g.revoked_at IS NULL AND g.expires_at > now() AND g.attempts < $2
        AND k.revoked_at IS NULL AND (k.expires_at IS NULL OR k.expires_at > now())`,
    [tokenDigest(token), GRANT_MAX_ATTEMPTS],
  );
  return Boolean(row);
}
