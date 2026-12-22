import { createHmac } from 'node:crypto';
import { expect, type BrowserContext, type Page } from '@playwright/test';

/**
 * Sign-in helpers shared by the admin specs.
 *  - Legacy mode (ADMIN_ACCESS_KEY + ADMIN_SUPER_KEY): the original two shared keys.
 *  - Staff mode (E2E_STAFF_KEY + E2E_STAFF_PASSWORD + E2E_TOTP_*): preview-only seeded test accounts
 *    (scripts/staff-admin.ts seed-e2e). The owner's real TOTP secret and recovery codes are never used in tests.
 */
export const ADMIN = process.env.ADMIN_PATH ?? '/newsroom-desk-dev';
export const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
export const STAFF_KEY = process.env.E2E_STAFF_KEY ?? '';
export const STAFF_PASSWORD = process.env.E2E_STAFF_PASSWORD ?? '';
export const MAILBOX_SECRET = process.env.E2E_MAILBOX_SECRET ?? '';
export const EMAIL_DOMAIN = process.env.E2E_EMAIL_DOMAIN ?? 'e2e.nextnews.test';
export const STAFF_MODE = Boolean(STAFF_KEY && STAFF_PASSWORD && process.env.E2E_TOTP_SUPER);
export const LEGACY_MODE = !STAFF_MODE && Boolean(process.env.ADMIN_ACCESS_KEY && process.env.ADMIN_SUPER_KEY);

/** A throwaway target whose content may be changed freely: a Vercel preview, or a local server started for the tests. */
export const ISOLATED = process.env.E2E_ISOLATED === '1' || /^https:\/\/[\w-]+\.vercel\.app\/?$/.test(BASE);

export type TestRole = 'super' | 'editor' | 'journalist' | 'journalist2';
export const ACCOUNTS: Record<TestRole, { email: string; totp: string }> = {
  super: { email: `e2e-super@${EMAIL_DOMAIN}`, totp: process.env.E2E_TOTP_SUPER ?? '' },
  editor: { email: `e2e-editor@${EMAIL_DOMAIN}`, totp: process.env.E2E_TOTP_EDITOR ?? '' },
  journalist: { email: `e2e-journalist@${EMAIL_DOMAIN}`, totp: '' },
  journalist2: { email: `e2e-journalist2@${EMAIL_DOMAIN}`, totp: '' },
};

// ─── RFC 6238 for tests (SHA-1, 6 digits, 30 s) ──────────────────────────────

function base32(secret: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.replace(/[\s=]/g, '').toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
}

export function totpAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', base32(secret)).update(counter).digest();
  const offset = mac[mac.length - 1]! & 0x0f;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

const usedSteps = new Map<string, number>();

/**
 * A code the server has not seen yet. The server accepts the current step and one step either side but never the same
 * or an earlier step twice, so use the next unused step (waiting if both nearby steps are spent).
 */
export async function freshTotp(secret: string): Promise<string> {
  for (;;) {
    const current = Math.floor(Date.now() / 30_000);
    const last = usedSteps.get(secret) ?? -1;
    const step = Math.max(current, last + 1);
    if (step <= current + 1) {
      usedSteps.set(secret, step);
      return totpAt(secret, step);
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }
}

/** After a replay rejection from an earlier run, skip ahead past the steps the server already recorded. */
export function markTotpUsed(secret: string) {
  usedSteps.set(secret, Math.floor(Date.now() / 30_000) + 1);
}

// ─── Sign-in ─────────────────────────────────────────────────────────────────

export async function enterStaffKey(page: Page, key = STAFF_KEY) {
  await page.goto(ADMIN);
  await page.fill('#staff-key', key);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();
}

export async function staffSignIn(page: Page, role: TestRole, password = STAFF_PASSWORD) {
  const account = ACCOUNTS[role];
  await enterStaffKey(page);
  await page.fill('#staff-email', account.email);
  await page.fill('#staff-password', password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  if (account.totp) {
    await expect(page.getByRole('heading', { name: 'Two-step verification' })).toBeVisible();
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await page.fill('#mfa-code', await freshTotp(account.totp));
      await page.getByRole('button', { name: 'Verify' }).click();
      const outcome = await Promise.race([
        page.waitForURL(`**${ADMIN}/dashboard`, { timeout: 15_000 }).then(() => 'ok' as const),
        page.getByRole('alert').filter({ hasText: 'was not accepted' }).waitFor({ timeout: 15_000 }).then(() => 'rejected' as const),
      ]);
      if (outcome === 'ok') break;
      markTotpUsed(account.totp);
    }
  }
  await page.waitForURL(`**${ADMIN}/dashboard`);
}

async function legacySignIn(page: Page) {
  await page.goto(ADMIN);
  await page.fill('#admin-key', process.env.ADMIN_ACCESS_KEY!);
  await page.getByRole('button', { name: 'Verify access key' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm Super Admin access' })).toBeVisible();
  await page.fill('#admin-key', process.env.ADMIN_SUPER_KEY!);
  await page.getByRole('button', { name: 'Open console' }).click();
  await page.waitForURL(`**${ADMIN}/dashboard`);
}

const savedCookies = new Map<string, Awaited<ReturnType<BrowserContext['cookies']>>>();

/**
 * Signs in (reusing this worker's earlier session for the role when it is still valid, so suites do not burn an
 * authenticator step per test) and lands on the dashboard.
 */
export async function signIn(page: Page, role: TestRole = 'super') {
  if (!STAFF_MODE) return legacySignIn(page);
  const saved = savedCookies.get(role);
  if (saved) {
    await page.context().addCookies(saved);
    await page.goto(`${ADMIN}/dashboard`);
    if (new URL(page.url()).pathname.endsWith('/dashboard')) return;
  }
  await staffSignIn(page, role);
  savedCookies.set(role, (await page.context().cookies()).filter((c) => c.name === 'tnn_staff_session'));
}

export function forgetSession(role: TestRole) {
  savedCookies.delete(role);
}

// ─── Preview test mailbox ────────────────────────────────────────────────────

export async function latestEmail(page: Page, to: string, kind: string, after: number): Promise<{ subject: string; body: string }> {
  for (let i = 0; i < 20; i += 1) {
    const res = await page.request.get(`/api/staff-account/test-mailbox?to=${encodeURIComponent(to)}`, { headers: { 'x-e2e-mailbox-secret': MAILBOX_SECRET } });
    expect(res.status()).toBe(200);
    const { messages } = (await res.json()) as { messages: { subject: string; kind: string; body: string; created_at: string }[] };
    const found = messages.find((m) => m.kind === kind && Date.parse(m.created_at) >= after - 5_000);
    if (found) return found;
    await new Promise((r) => setTimeout(r, 1_000));
  }
  throw new Error(`No ${kind} email for ${to}`);
}

export const linkIn = (body: string) => /(https?:\/\/\S+\/staff-account\/\S+#token=\S+)/.exec(body)?.[1] ?? '';
