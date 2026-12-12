/**
 * Password policy (NIST SP 800-63B rev. 4 / OWASP): length only, no composition rules or forced rotation.
 * 15–128 characters (counted as Unicode code points after NFKC normalisation, never truncated), checked against a local
 * list of common passwords, the account's own details and, privately, the Have I Been Pwned range API (k-anonymity:
 * only the first 5 hex characters of the SHA-1 digest leave the server). Hashing is Argon2id with OWASP's parameters.
 */
import { createHash } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

export const PASSWORD_MIN = 15;
export const PASSWORD_MAX = 128;

const ARGON2 = { algorithm: 2 as const, memoryCost: 19_456, timeCost: 2, parallelism: 1 };

/** Most-used passwords and phrases (from public breach-frequency lists) plus site-specific words, lower-cased. */
const COMMON = new Set(
  [
    '123456789012345', '1234567890123456', '12345678901234567890', '111111111111111', '000000000000000',
    'passwordpassword', 'password1234567', 'password123456789', 'passwordpassword1', 'qwertyuiopasdfgh',
    'qwertyuiopasdfghjkl', 'qwertyqwertyqwerty', '1q2w3e4r5t6y7u8i', 'iloveyouiloveyou', 'letmeinletmein',
    'administrator123', 'administrator1234', 'welcomewelcome', 'welcome123456789', 'changemechangeme',
    'correcthorsebatterystaple', 'trustno1trustno1', 'abcdefghijklmnop', 'abcdefghijklmnopqrstuvwxyz',
    'thenextnewsnewsroom', 'thenextnews12345', 'nextnewsnextnews', 'newsroomnewsroom', 'thenextnewspassword',
    'bangladesh123456', 'bangladeshbangladesh', 'dhakadhakadhaka', 'superadminsuperadmin', 'superadmin123456',
  ].map((p) => p.toLowerCase()),
);

export type PasswordProblem = 'too-short' | 'too-long' | 'common' | 'personal' | 'breached' | 'repetitive';

export const PASSWORD_MESSAGES: Record<PasswordProblem, string> = {
  'too-short': `Use at least ${PASSWORD_MIN} characters. A few unrelated words make a strong, memorable passphrase.`,
  'too-long': `Use at most ${PASSWORD_MAX} characters.`,
  common: 'That password is too common. Choose something less predictable.',
  personal: 'Do not base the password on your name, email address or the newsroom’s name.',
  breached: 'That password has appeared in a known data breach. Choose a different one.',
  repetitive: 'That password is too repetitive. Choose something less predictable.',
};

export function normalizePassword(password: string): string {
  return password.normalize('NFKC');
}

export function passwordLength(password: string): number {
  return [...normalizePassword(password)].length;
}

/** Offline checks. `context` holds the account's email and name, which must not be the basis of the password. */
export function checkPasswordLocally(password: string, context: string[] = []): PasswordProblem | null {
  const length = passwordLength(password);
  if (length < PASSWORD_MIN) return 'too-short';
  if (length > PASSWORD_MAX) return 'too-long';
  const lowered = normalizePassword(password).toLowerCase();
  const compact = lowered.replace(/[\s\p{P}\p{S}]/gu, '');
  if (COMMON.has(lowered) || COMMON.has(compact)) return 'common';
  if (new Set([...lowered.replace(/\s/g, '')]).size <= 3) return 'repetitive';
  const words = context
    .flatMap((c) => c.toLowerCase().split(/[@.\s_+-]+/))
    .filter((w) => w.length >= 4)
    .concat(['thenextnews', 'nextnews', 'newsroom']);
  // Rejected when the password is mostly one of those words (repeated or with a short suffix).
  if (words.some((w) => compact.includes(w) && compact.length - w.length < 8)) return 'personal';
  return null;
}

/**
 * Have I Been Pwned range query (free, no key). Returns true when the password is in the breach corpus. Fails open
 * (returns false) if the service is unreachable, so an outage cannot block password changes; the caller logs that.
 */
export async function isBreached(password: string, fetcher: typeof fetch = fetch): Promise<boolean | 'unavailable'> {
  const digest = createHash('sha1').update(normalizePassword(password), 'utf8').digest('hex').toUpperCase();
  const prefix = digest.slice(0, 5);
  const suffix = digest.slice(5);
  try {
    const response = await fetcher(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { 'Add-Padding': 'true', 'User-Agent': 'the-next-news-newsroom' },
      signal: AbortSignal.timeout(2500),
      cache: 'no-store',
    });
    if (!response.ok) return 'unavailable';
    const body = await response.text();
    return body.split('\n').some((line) => {
      const [hashSuffix, count] = line.trim().split(':');
      return hashSuffix === suffix && Number(count) > 0;
    });
  } catch {
    return 'unavailable';
  }
}

export async function hashPassword(password: string): Promise<string> {
  return hash(normalizePassword(password), ARGON2);
}

/** A precomputed hash so unknown accounts take as long to reject as known ones. */
let dummyHash: Promise<string> | null = null;

export async function verifyPassword(stored: string | null, password: string): Promise<boolean> {
  if (passwordLength(password) > PASSWORD_MAX) return false;
  if (!stored) {
    dummyHash ??= hash('timing-equaliser-not-a-password', ARGON2);
    await verify(await dummyHash, normalizePassword(password)).catch(() => false);
    return false;
  }
  try {
    return await verify(stored, normalizePassword(password));
  } catch {
    return false;
  }
}
