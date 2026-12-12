/**
 * Fixed-window counters held in Postgres, so limits apply across serverless instances. One atomic upsert per attempt:
 * concurrent requests cannot all read a stale count. Bucket names contain only keyed digests, never raw IPs or emails.
 */
import { keyedDigest } from './crypto';
import { staffConfig } from './config';
import { one } from './db';

export interface Limit {
  max: number;
  windowSeconds: number;
}

export const LIMITS = {
  /** Failed Staff Access Key entries per IP (successful entries are refunded). */
  gateIp: { max: 10, windowSeconds: 15 * 60 },
  /** Failed password attempts per IP and per account (an attacker needs a valid key first; windows expire, so no permanent lockout). */
  signinIp: { max: 20, windowSeconds: 15 * 60 },
  signinAccount: { max: 10, windowSeconds: 15 * 60 },
  /** Recovery emails per account and per IP. */
  forgotAccount: { max: 3, windowSeconds: 60 * 60 },
  forgotIp: { max: 10, windowSeconds: 60 * 60 },
  /** Public recovery and invitation endpoints, per IP. */
  publicIp: { max: 30, windowSeconds: 15 * 60 },
  reauthAccount: { max: 10, windowSeconds: 15 * 60 },
} satisfies Record<string, Limit>;

export function bucket(kind: string, value: string): string {
  return `${kind}:${keyedDigest(staffConfig().pepper, 'rate-limit', value).toString('base64url').slice(0, 32)}`;
}

/** Counts this attempt and reports whether it is within the limit. */
export async function hit(name: string, limit: Limit): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const row = await one<{ count: number; reset: number }>(
    `INSERT INTO staff_auth.rate_limits AS r (bucket, window_start, count) VALUES ($1, now(), 1)
     ON CONFLICT (bucket) DO UPDATE SET
       count = CASE WHEN r.window_start <= now() - make_interval(secs => $2) THEN 1 ELSE r.count + 1 END,
       window_start = CASE WHEN r.window_start <= now() - make_interval(secs => $2) THEN now() ELSE r.window_start END
     RETURNING count, ceil(extract(epoch FROM (window_start + make_interval(secs => $2) - now())))::int AS reset`,
    [name, limit.windowSeconds],
  );
  const count = row?.count ?? Number.MAX_SAFE_INTEGER;
  return { allowed: count <= limit.max, retryAfterSeconds: Math.max(row?.reset ?? limit.windowSeconds, 1) };
}

/**
 * Gives back an attempt that turned out to be legitimate. Attempts are counted *before* verification (so a burst of
 * parallel guesses cannot all slip under the limit) and refunded on success, so only failures accumulate and a busy
 * office behind one IP address is never locked out by its own successful sign-ins.
 */
export async function refund(name: string): Promise<void> {
  await one('UPDATE staff_auth.rate_limits SET count = greatest(count - 1, 0) WHERE bucket = $1', [name]);
}

export async function clear(name: string): Promise<void> {
  await one('DELETE FROM staff_auth.rate_limits WHERE bucket = $1', [name]);
}
