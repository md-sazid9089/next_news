/**
 * Cryptographic helpers for staff authentication. Thin wrappers over node:crypto: CSPRNG tokens, SHA-256 / HMAC-SHA-256
 * digests and AES-256-GCM. No primitives are implemented here.
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** A URL-safe random token with `bytes` of entropy (default 256 bits). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** Digest for high-entropy tokens (sessions, grants, reset and invitation links): SHA-256 is sufficient. */
export function tokenDigest(token: string): Buffer {
  return createHash('sha256').update(token, 'utf8').digest();
}

/** Keyed digest with domain separation, for values that need a secret (staff keys, recovery codes, IP buckets). */
export function keyedDigest(secret: string, purpose: string, value: string): Buffer {
  return createHmac('sha256', secret).update(`${purpose}\u0000${value}`, 'utf8').digest();
}

export function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

const BASE32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I: easy to read back

/** Staff Access Key: 26 characters from a 32-symbol alphabet = 130 bits, grouped for readability. */
export function generateStaffKey(): string {
  const chars = Array.from({ length: 26 }, () => BASE32[randomInt(BASE32.length)]).join('');
  return `tnn-${chars.match(/.{1,6}/g)!.join('-')}`;
}

/** Recovery code: 12 characters = 60 bits, shown as xxxx-xxxx-xxxx. Stored only as a keyed digest. */
export function generateRecoveryCode(): string {
  const chars = Array.from({ length: 12 }, () => BASE32[randomInt(BASE32.length)]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
}

/** Canonical form so dashes, spaces and case do not matter when a code or key is typed back. */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function normalizeStaffKey(input: string): string {
  const compact = input.trim().toUpperCase().replace(/[\s-]/g, '');
  return compact.startsWith('TNN') ? compact.slice(3) : compact;
}

/** AES-256-GCM with a 96-bit random IV; `context` (for example the user id) is bound as associated data. */
export function encryptSecret(keyBase64: string, plaintext: string, context: string): string {
  const key = Buffer.from(keyBase64, 'base64');
  if (key.length !== 32) throw new Error('MFA encryption key must be 32 bytes');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(context, 'utf8'));
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return `v1.${Buffer.concat([iv, body, cipher.getAuthTag()]).toString('base64url')}`;
}

export function decryptSecret(keyBase64: string, sealed: string, context: string): string {
  const [version, data] = sealed.split('.');
  if (version !== 'v1' || !data) throw new Error('Unknown secret format');
  const raw = Buffer.from(data, 'base64url');
  const key = Buffer.from(keyBase64, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
  decipher.setAAD(Buffer.from(context, 'utf8'));
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([decipher.update(raw.subarray(12, raw.length - 16)), decipher.final()]).toString('utf8');
}
