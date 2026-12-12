/**
 * RFC 6238 TOTP via the maintained `otpauth` library (SHA-1, 6 digits, 30 s: what Google Authenticator expects).
 * This module only checks codes; replay protection is the caller's atomic `totp_last_step` update.
 */
import { Secret, TOTP } from 'otpauth';
import QRCode from 'qrcode';

export const TOTP_ISSUER = 'The Next News';
const PERIOD = 30;

function totp(secretBase32: string, email: string): TOTP {
  return new TOTP({ issuer: TOTP_ISSUER, label: email, algorithm: 'SHA1', digits: 6, period: PERIOD, secret: Secret.fromBase32(secretBase32) });
}

/** A new 160-bit secret, base32-encoded. */
export function newTotpSecret(): string {
  return new Secret({ size: 20 }).base32;
}

export function totpUri(secretBase32: string, email: string): string {
  return totp(secretBase32, email).toString();
}

export async function totpQrSvg(secretBase32: string, email: string): Promise<string> {
  return QRCode.toString(totpUri(secretBase32, email), { type: 'svg', errorCorrectionLevel: 'M', margin: 2 });
}

/** The time step a valid code belongs to (allowing one step of clock drift either way), or null. */
export function matchTotp(secretBase32: string, email: string, code: string, now = Date.now()): number | null {
  const token = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(token)) return null;
  const delta = totp(secretBase32, email).validate({ token, timestamp: now, window: 1 });
  if (delta === null) return null;
  return Math.floor(now / 1000 / PERIOD) + delta;
}

/** For tests and the offline tool: the code for a given time. */
export function totpCode(secretBase32: string, now = Date.now()): string {
  return totp(secretBase32, 'test@example.invalid').generate({ timestamp: now });
}

/** Groups the secret for manual entry, e.g. ABCD EFGH … */
export function formatSecret(secretBase32: string): string {
  return secretBase32.match(/.{1,4}/g)?.join(' ') ?? secretBase32;
}
