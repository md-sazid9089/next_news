import { spawnSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { ACCOUNTS, ADMIN, BASE, MAILBOX_SECRET, STAFF_MODE, STAFF_PASSWORD, enterStaffKey, latestEmail, linkIn, staffSignIn, totpAt } from './auth';

/**
 * Emergency recovery drill (docs/ACCOUNT_RECOVERY_RUNBOOK.md section 5) against the preview test Super Admin.
 * Runs the real offline command, `pnpm staff:admin recover-owner`, in the Docker app container against the preview
 * database, then checks every promise the runbook makes. It never touches the owner account or production.
 * Opt-in: RECOVERY_DRILL=1 plus the preview DATABASE_URL, PAYLOAD_SECRET, STAFF_KEY_PEPPER, MFA_ENCRYPTION_KEY and
 * EMAIL_TRANSPORT=test in the environment. Afterwards, rerun `seed-e2e` to restore the shared test account.
 */
test.skip(process.env.RECOVERY_DRILL !== '1', 'Opt-in drill: set RECOVERY_DRILL=1');
test.skip(!STAFF_MODE || !MAILBOX_SECRET, 'Needs the seeded preview E2E accounts and the test mailbox');
test.skip(/nextnews\.online/i.test(BASE), 'Never against production');
test.describe.configure({ mode: 'serial', timeout: 300_000 });

const PASS_THROUGH = ['DATABASE_URL', 'PAYLOAD_SECRET', 'STAFF_KEY_PEPPER', 'MFA_ENCRYPTION_KEY', 'STAFF_AUTH_MODE', 'EMAIL_TRANSPORT', 'E2E_EMAIL_DOMAIN'];

function recoverOwner(email: string, reason: string) {
  if (process.env.EMAIL_TRANSPORT !== 'test') throw new Error('The drill needs EMAIL_TRANSPORT=test');
  const env = { ...process.env, AUTH_ORIGIN: new URL(BASE).origin, NODE_ENV: 'development' as const };
  // Values are passed by name (`-e NAME`), so they never appear on a command line or in output.
  const flags = [...PASS_THROUGH, 'AUTH_ORIGIN', 'NODE_ENV'].flatMap((name) => ['-e', name]);
  const run = spawnSync('docker', ['compose', 'run', '--rm', '--no-deps', ...flags, 'app', 'pnpm', 'staff:admin', 'recover-owner', `email=${email}`, `reason=${reason}`], {
    env,
    cwd: process.env.REPO_DIR ?? process.cwd(),
    encoding: 'utf8',
    timeout: 240_000,
  });
  return { status: run.status, out: `${run.stdout ?? ''}${run.stderr ?? ''}` };
}

test('only-Super-Admin recovery: MFA cleared, sessions revoked, single-use link, re-enrollment required', async ({ page, browser }) => {
  const account = ACCOUNTS.super;
  // 1. A signed-in session that must not survive recovery.
  await staffSignIn(page, 'super');
  await expect(page.getByTestId('console-identity')).toBeVisible();

  // 2. The offline command. A non-Super-Admin address is refused.
  const refused = recoverOwner(ACCOUNTS.journalist.email, 'drill: must be refused');
  expect(refused.status).not.toBe(0);
  expect(refused.out).toContain('no active Super Admin');
  const started = Date.now();
  const timer = Date.now();
  const ran = recoverOwner(account.email, 'preview drill: lost phone and recovery codes');
  expect(ran.status, ran.out.slice(-400)).toBe(0);
  expect(ran.out).toContain('Recovery email sent');
  console.log(`recover-owner command: ${Date.now() - timer} ms`);

  // 3. The earlier session is gone.
  await page.goto(`${ADMIN}/dashboard`);
  await expect(page).toHaveURL(/reason=signin/);

  // 4. The emailed link works once and does not reveal the newsroom address.
  const device = await browser.newContext({ baseURL: BASE });
  const tab = await device.newPage();
  const mail = await latestEmail(tab, account.email, 'reset', started);
  const link = linkIn(mail.body);
  expect(link).toContain('/staff-account/reset#token=');
  expect(link).not.toContain(ADMIN);
  await tab.goto(link);
  const newPassword = `drill harbor ${Date.now()} lantern meadow`;
  await tab.fill('#new-password', newPassword);
  await tab.fill('#confirm-password', newPassword);
  await tab.getByRole('button', { name: 'Save new password' }).click();
  await expect(tab.getByRole('heading', { name: 'Password updated' })).toBeVisible();
  await tab.goto('about:blank');
  await tab.goto(link);
  await expect(tab.getByRole('heading', { name: 'This link can’t be used' })).toBeVisible();

  // 5. The old password no longer works; the new one leads to a fresh authenticator enrollment (old one cleared).
  await enterStaffKey(tab);
  await tab.fill('#staff-email', account.email);
  await tab.fill('#staff-password', STAFF_PASSWORD);
  await tab.getByRole('button', { name: 'Sign in' }).click();
  await expect(tab.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText('Email or password is incorrect.');
  await enterStaffKey(tab);
  await tab.fill('#staff-email', account.email);
  await tab.fill('#staff-password', newPassword);
  await tab.getByRole('button', { name: 'Sign in' }).click();
  await expect(tab.getByRole('heading', { name: 'Set up Google Authenticator' })).toBeVisible();
  const secret = (await tab.getByTestId('totp-secret').innerText()).replace(/\s/g, '');
  expect(secret).not.toBe(account.totp.replace(/\s/g, '').toUpperCase());
  await tab.fill('#enroll-code', totpAt(secret, Math.floor(Date.now() / 30_000)));
  await tab.getByRole('button', { name: 'Turn on two-step verification' }).click();
  await expect(tab.getByTestId('recovery-codes').locator('code')).toHaveCount(10);
  await tab.getByLabel('I have stored these recovery codes somewhere safe').check();
  await tab.getByRole('button', { name: 'Continue to the newsroom' }).click();
  await tab.waitForURL(`**${ADMIN}/dashboard`);

  // 6. The audit log records the recovery.
  await tab.goto(`${ADMIN}/security`);
  await expect(tab.getByRole('cell', { name: 'owner.recovery' }).first()).toBeVisible();
  await device.close();
});
