/**
 * Staff authentication configuration, validated once per process. Every value is server-only (none use NEXT_PUBLIC_).
 * Missing or malformed secrets make staff sign-in unavailable (fail closed) rather than falling back to weak defaults.
 */

export type StaffAuthMode = 'legacy' | 'transition' | 'staff';
export type EmailTransport = 'resend' | 'test' | 'disabled';

export interface StaffConfig {
  mode: StaffAuthMode;
  /** True when every secret staff sign-in needs is present and well formed. */
  ready: boolean;
  problems: string[];
  pepper: string;
  mfaKey: string;
  origin: string;
  production: boolean;
  email: {
    transport: EmailTransport;
    apiKey: string;
    securityFrom: string;
    inviteFrom: string;
    replyTo: string;
    /** Outside production, real email may only go to these addresses (exact match or @domain). */
    allowedRecipients: string[];
  };
  mailboxSecret: string;
  ownerEmail: string;
}

const SENDER = /^[^<>\r\n]{1,80} <[^\s<>@]+@[^\s<>@]+\.[a-z]{2,}>$|^[^\s<>@]+@[^\s<>@]+\.[a-z]{2,}$/i;
export const EMAIL = /^[^\s@<>"',;]{1,64}@[a-z0-9.-]{1,189}\.[a-z]{2,}$/i;

/** Vercel production, or a self-hosted NODE_ENV=production build that is not marked as a preview. */
type Env = Record<string, string | undefined>;

export function isProductionDeployment(env: Env = process.env): boolean {
  if (env.VERCEL_ENV) return env.VERCEL_ENV === 'production';
  return env.NODE_ENV === 'production';
}

export function readStaffConfig(env: Env = process.env): StaffConfig {
  const problems: string[] = [];
  const production = isProductionDeployment(env);
  const rawMode = (env.STAFF_AUTH_MODE ?? 'legacy').trim();
  const mode: StaffAuthMode = rawMode === 'staff' || rawMode === 'transition' ? rawMode : 'legacy';
  if (!['legacy', 'transition', 'staff'].includes(rawMode)) problems.push('STAFF_AUTH_MODE must be legacy, transition or staff');

  // Secrets are trimmed: a stray CR or newline from an env file would otherwise silently change every digest.
  const pepper = (env.STAFF_KEY_PEPPER ?? '').trim();
  if (pepper.length < 32) problems.push('STAFF_KEY_PEPPER must be at least 32 characters');

  const mfaKey = (env.MFA_ENCRYPTION_KEY ?? '').trim();
  if (Buffer.from(mfaKey, 'base64').length !== 32) problems.push('MFA_ENCRYPTION_KEY must be 32 bytes, base64-encoded');

  let origin = '';
  // Links in emails use a configured origin, never the request's Host header. Previews may fall back to the branch URL
  // that Vercel itself provides; production must set AUTH_ORIGIN explicitly.
  const configuredOrigin = env.AUTH_ORIGIN || (env.VERCEL_ENV === 'preview' && env.VERCEL_BRANCH_URL ? `https://${env.VERCEL_BRANCH_URL}` : '');
  try {
    const url = new URL(configuredOrigin);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol === 'https:' || (local && !production)) origin = url.origin;
    else problems.push('AUTH_ORIGIN must be an https:// origin');
  } catch {
    problems.push('AUTH_ORIGIN must be an absolute URL');
  }

  const apiKey = env.RESEND_API_KEY ?? '';
  const requested = (env.EMAIL_TRANSPORT ?? '').trim();
  let transport: EmailTransport = requested === 'test' || requested === 'resend' || requested === 'disabled' ? requested : apiKey ? 'resend' : 'disabled';
  if (transport === 'test' && production) {
    problems.push('EMAIL_TRANSPORT=test is not allowed in production');
    transport = 'disabled';
  }
  if (transport === 'resend' && !/^re_[A-Za-z0-9_]{10,}$/.test(apiKey)) {
    problems.push('RESEND_API_KEY is missing or malformed');
    transport = 'disabled';
  }
  const securityFrom = env.AUTH_EMAIL_FROM || 'The Next News Security <security@auth.nextnews.online>';
  const inviteFrom = env.AUTH_EMAIL_INVITE_FROM || 'The Next News <newsroom@auth.nextnews.online>';
  const replyTo = env.AUTH_EMAIL_REPLY_TO || '';
  if (!SENDER.test(securityFrom) || !SENDER.test(inviteFrom)) problems.push('AUTH_EMAIL_FROM / AUTH_EMAIL_INVITE_FROM must be "Name <address>"');
  if (replyTo && !EMAIL.test(replyTo)) problems.push('AUTH_EMAIL_REPLY_TO must be an email address');
  const allowedRecipients = (env.EMAIL_ALLOWED_RECIPIENTS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const mailboxSecret = (env.E2E_MAILBOX_SECRET ?? '').trim();
  const ownerEmail = (env.OWNER_EMAIL ?? '').trim().toLowerCase();

  const ready = pepper.length >= 32 && Buffer.from(mfaKey, 'base64').length === 32 && origin !== '';
  return {
    mode,
    ready,
    problems,
    pepper,
    mfaKey,
    origin,
    production,
    email: { transport, apiKey, securityFrom, inviteFrom, replyTo, allowedRecipients },
    mailboxSecret: !production && transport === 'test' && mailboxSecret.length >= 32 ? mailboxSecret : '',
    ownerEmail: EMAIL.test(ownerEmail) ? ownerEmail : '',
  };
}

let cached: StaffConfig | null = null;

export function staffConfig(): StaffConfig {
  cached ??= readStaffConfig();
  return cached;
}

/** Staff sign-in replaces or accompanies the shared keys only when it is fully configured. */
export function staffAuthActive(): boolean {
  const config = staffConfig();
  return config.mode !== 'legacy' && config.ready;
}

/** Legacy shared-key sign-in works in `legacy` and `transition` mode and is refused once `staff` mode is on. */
export function legacyAuthAllowed(): boolean {
  const config = staffConfig();
  return config.mode !== 'staff' || !config.ready;
}

export function recipientAllowed(config: StaffConfig, email: string): boolean {
  if (config.production) return true;
  const address = email.toLowerCase();
  return config.email.allowedRecipients.some((rule) => (rule.startsWith('@') ? address.endsWith(rule) : address === rule));
}
