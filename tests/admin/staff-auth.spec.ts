import { expect, test, type Browser, type Page } from '@playwright/test';
import {
  ACCOUNTS,
  ADMIN,
  BASE,
  EMAIL_DOMAIN,
  MAILBOX_SECRET,
  STAFF_KEY,
  STAFF_MODE,
  STAFF_PASSWORD,
  enterStaffKey,
  forgetSession,
  freshTotp,
  latestEmail,
  linkIn,
  signIn,
  staffSignIn,
  totpAt,
} from './auth';

/**
 * Staff identity: gate, password, TOTP, enrollment, recovery, invitations, RBAC and revocation.
 * Preview only: needs the seeded E2E accounts and EMAIL_TRANSPORT=test (mailbox). Never runs against production.
 */
test.skip(!STAFF_MODE || !MAILBOX_SECRET, 'Set the E2E_STAFF_* variables and E2E_MAILBOX_SECRET (preview with seeded test accounts)');
test.skip(/nextnews\.online/i.test(BASE), 'Staff-auth tests create accounts and never run against production');
// Several tests sign in two or three accounts through the full gate → password → TOTP flow on a cold deployment.
test.describe.configure({ mode: 'serial', timeout: 180_000 });

const origin = new URL(BASE).origin;
const post = (page: Page, path: string, data: unknown) => page.request.post(path, { data, headers: { origin } });
const content = (page: Page, method: string, args: unknown[] = []) => post(page, `${ADMIN}/api/content`, { method, args });
/** The page's own notices; Next.js also renders an empty role=alert route announcer. */
const notice = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

async function navLabels(page: Page): Promise<string[]> {
  const menu = page.getByRole('button', { name: 'Open navigation' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('navigation').getByRole('link').first().waitFor();
  const labels = await page.getByRole('navigation').getByRole('link').allInnerTexts();
  const close = page.getByRole('button', { name: 'Close navigation' });
  if (await close.isVisible()) await close.click();
  return labels.map((l) => l.trim());
}

async function freshContext(browser: Browser) {
  const context = await browser.newContext({ baseURL: BASE });
  return { context, page: await context.newPage() };
}

test.describe('gate and public surface', () => {
  test('sign-in and recovery pages are private, uncached and not indexable', async ({ page, request }) => {
    const signin = await request.get(ADMIN);
    expect(signin.headers()['cache-control']).toContain('no-store');
    expect(signin.headers()['referrer-policy']).toBe('no-referrer');
    const reset = await request.get('/staff-account/reset');
    expect(reset.status()).toBe(200);
    expect(reset.headers()['cache-control']).toContain('no-store');
    expect(reset.headers()['referrer-policy']).toBe('no-referrer');
    expect(await reset.text()).not.toContain(ADMIN);
    await page.goto('/staff-account/reset');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.getByRole('heading', { name: 'This link can’t be used' })).toBeVisible();
    await noOverflow(page);
  });

  test('legacy shared-key endpoints are gone and sign-in needs a gate grant', async ({ page }) => {
    for (const action of ['access-key', 'super-key']) {
      expect((await post(page, `${ADMIN}/api/auth/${action}`, { key: 'x' })).status(), action).toBe(404);
    }
    const direct = await post(page, `${ADMIN}/api/auth/signin`, { email: ACCOUNTS.journalist.email, password: STAFF_PASSWORD });
    expect(direct.status()).toBe(401);
    expect(await direct.json()).toMatchObject({ error: 'gate-required' });
    const forgot = await post(page, `${ADMIN}/api/auth/forgot`, { email: ACCOUNTS.journalist.email });
    expect(forgot.status()).toBe(401);
    expect((await post(page, `${ADMIN}/api/content`, { method: 'listArticles', args: [{}] })).status()).toBe(401);
    expect((await page.request.post(`${ADMIN}/api/auth/gate`, { data: { key: STAFF_KEY } })).status(), 'no Origin header').toBe(403);
  });

  test('a wrong Staff Access Key is refused without revealing anything', async ({ page }) => {
    await page.goto(ADMIN);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Enter the Staff Access Key.')).toBeVisible();
    await page.fill('#staff-key', 'tnn-WRONG0-WRONG0-WRONG0-WRONG0-WR');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'was not accepted' })).toBeVisible();
    await noOverflow(page);
  });

  test('wrong password and unknown account give the same answer', async ({ page }) => {
    await enterStaffKey(page);
    await page.fill('#staff-email', ACCOUNTS.journalist.email);
    await page.fill('#staff-password', 'not the right password at all');
    const answer = async () => {
      const response = page.waitForResponse((r) => r.url().endsWith('/api/auth/signin'));
      await page.getByRole('button', { name: 'Sign in' }).click();
      const result = await response;
      await expect(notice(page)).toContainText('Email or password is incorrect.');
      return { status: result.status(), body: await result.json(), text: (await notice(page).innerText()).replace(/\d+ attempts?/, '') };
    };
    const known = await answer();
    await page.fill('#staff-email', `nobody@${EMAIL_DOMAIN}`);
    await page.fill('#staff-password', 'not the right password at all');
    const unknown = await answer();
    expect(unknown.status).toBe(known.status);
    expect(Object.keys(unknown.body).sort()).toEqual(Object.keys(known.body).sort());
    expect(unknown.body.error).toBe(known.body.error);
    expect(unknown.text).toBe(known.text);
    const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(storage).not.toContain(STAFF_KEY);
    expect(storage).not.toContain('not the right password');
  });
});

test.describe('roles', () => {
  test('a journalist signs in without MFA and only sees newsroom drafting tools', async ({ page }) => {
    await signIn(page, 'journalist');
    await expect(page.getByTestId('console-identity')).toContainText('Journalist');
    const labels = await navLabels(page);
    for (const hidden of ['Staff', 'Access Keys', 'Advertisements', 'SEO & Settings', 'Security & Audit', 'Homepage Manager', 'Publishing Queue', 'Analytics']) {
      expect(labels, hidden).not.toContain(hidden);
    }
    expect(labels).toContain('My Account');
    await page.goto(`${ADMIN}/staff`);
    await expect(page).toHaveURL(/dashboard\?denied=1/);
    for (const [method, args] of [['listCampaigns', []], ['saveSettings', [{}]], ['deleteArticle', ['x']], ['getHomepage', []], ['listActivity', [10]]] as const) {
      const res = await content(page, method, [...args]);
      expect(res.status(), method).toBe(403);
    }
    expect((await page.request.get(`${ADMIN}/api/staff/staff`)).status()).toBe(403);
    expect((await post(page, `${ADMIN}/api/staff/create-key`, { name: 'nope' })).status()).toBe(403);
  });

  test('a journalist can draft but not publish, and cannot touch other stories', async ({ page }) => {
    await signIn(page, 'journalist');
    const now = new Date().toISOString();
    const id = `e2e-j-${Date.now()}`;
    const version = { headline: 'Journalist draft', excerpt: 'x', body: '<p>x</p>', status: 'draft', seo: {} };
    const article = { id, type: 'news', category: 'bangladesh', tags: [], authorId: 'a1', image: null, versions: { en: version }, createdAt: now, updatedAt: now, origin: 'newsroom', ownerId: 'someone-else', assignees: ['x'] };
    const saved = await content(page, 'saveArticle', [article, 'draft']);
    expect(saved.status(), await saved.text()).toBe(200);
    const stored = ((await saved.json()) as { result: { ownerId: string; assignees: string[]; updatedAt: string } }).result;
    expect(stored.ownerId, 'owner comes from the session, not the browser').not.toBe('someone-else');
    expect(stored.assignees).toEqual([]);
    const publish = await content(page, 'setVersionStatus', [id, 'en', 'published']);
    expect(publish.status()).toBe(403);
    const sneaky = await content(page, 'saveArticle', [{ ...article, ownerId: stored.ownerId, updatedAt: stored.updatedAt, versions: { en: { ...version, status: 'published' } } }, 'x']);
    expect(sneaky.status()).toBe(403);
    expect((await content(page, 'setVersionStatus', [id, 'en', 'ready'])).status()).toBe(200);
    // Another journalist cannot see it.
    const other = await freshContext(page.context().browser()!);
    await signIn(other.page, 'journalist2');
    const read = await content(other.page, 'getArticle', [id]);
    expect(((await read.json()) as { result: unknown }).result).toBeNull();
    await other.context.close();
    // An editor can, and cleans up.
    const editor = await freshContext(page.context().browser()!);
    await signIn(editor.page, 'editor');
    expect((await content(editor.page, 'deleteArticle', [id])).status()).toBe(200);
    await editor.context.close();
  });

  test('an editor needs TOTP and can publish but not manage ads, settings or staff', async ({ page }) => {
    await signIn(page, 'editor');
    await expect(page.getByTestId('console-identity')).toContainText('Editor');
    const labels = await navLabels(page);
    expect(labels).toContain('Homepage Manager');
    expect(labels).toContain('Publishing Queue');
    for (const hidden of ['Staff', 'Access Keys', 'Advertisements', 'SEO & Settings']) expect(labels).not.toContain(hidden);
    expect((await content(page, 'listCampaigns')).status()).toBe(403);
    expect((await content(page, 'getHomepage')).status()).toBe(200);
  });

  test('a super admin sees staff, keys and the audit log', async ({ page }) => {
    await signIn(page, 'super');
    const labels = await navLabels(page);
    for (const shown of ['Staff', 'Access Keys', 'Security & Audit', 'Advertisements', 'My Account']) expect(labels).toContain(shown);
    await page.goto(`${ADMIN}/staff`);
    await expect(page.getByRole('heading', { name: 'Staff', level: 1 })).toBeVisible();
    await expect(page.getByTestId(`staff-row-${ACCOUNTS.editor.email}`)).toBeVisible();
    await noOverflow(page);
    await page.goto(`${ADMIN}/access-keys`);
    await expect(page.getByRole('heading', { name: 'Staff Access Keys' })).toBeVisible();
    await expect(page.getByText('tnn-')).toHaveCount(0);
    await page.goto(`${ADMIN}/security`);
    await expect(page.getByRole('cell', { name: 'signin.success' }).first()).toBeVisible();
    await noOverflow(page);
  });
});

test.describe('recovery and onboarding', () => {
  test('forgot password → email link on another device → new password; MFA unchanged, sessions revoked', async ({ page, browser }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Changes a shared test account; runs once');
    const role = 'journalist2' as const;
    await signIn(page, role);
    const started = Date.now();
    const other = await freshContext(browser);
    await enterStaffKey(other.page);
    await other.page.getByRole('button', { name: 'Forgot password?' }).click();
    await other.page.fill('#forgot-email', ACCOUNTS[role].email);
    await other.page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(other.page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    const mail = await latestEmail(other.page, ACCOUNTS[role].email, 'reset', started);
    const link = linkIn(mail.body);
    expect(link).toContain('/staff-account/reset#token=');
    expect(link).not.toContain(ADMIN);
    await other.context.close();

    // Opening the link alone (as a mail scanner would) does not use it.
    const device = await freshContext(browser);
    const scanner = await device.page.request.get(link.split('#')[0]!);
    expect(scanner.status()).toBe(200);
    await device.page.goto(link);
    await expect(device.page).toHaveURL(/\/staff-account\/reset$/);
    const newPassword = `harbor lantern ${Date.now()} meadow`;
    await device.page.fill('#new-password', newPassword);
    await device.page.fill('#confirm-password', newPassword);
    await device.page.getByRole('button', { name: 'Save new password' }).click();
    await expect(device.page.getByRole('heading', { name: 'Password updated' })).toBeVisible();
    // A real page load (the address already matches the link apart from the fragment, which would not reload).
    await device.page.goto('about:blank');
    await device.page.goto(link);
    await expect(device.page.getByRole('heading', { name: 'This link can’t be used' })).toBeVisible();
    await device.context.close();

    // The earlier session was revoked.
    await page.goto(`${ADMIN}/dashboard`);
    await expect(page).toHaveURL(/reason=signin/);
    forgetSession(role);
    await staffSignIn(page, role, newPassword);
    // Put the shared password back through the account screen (exercises change-password).
    await page.goto(`${ADMIN}/account`);
    await page.fill('#current-password', newPassword);
    await page.fill('#new-password', STAFF_PASSWORD);
    await page.fill('#confirm-password', STAFF_PASSWORD);
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByText('Password changed.')).toBeVisible();
  });

  test('invitation → accept with the staff key → enroll MFA → recovery codes → sign in with a recovery code', async ({ page, browser }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Creates an account; runs once');
    await signIn(page, 'super');
    const email = `e2e-invitee-${Date.now()}@${EMAIL_DOMAIN}`;
    await page.goto(`${ADMIN}/staff`);
    await page.getByRole('button', { name: 'Invite staff' }).click();
    const started = Date.now();
    await page.fill('#invite-name', 'E2E Invitee');
    await page.fill('#invite-email', email);
    await page.selectOption('#invite-role', 'EDITOR');
    await page.getByRole('button', { name: 'Send invitation' }).click();
    const reauth = page.getByRole('dialog', { name: 'Confirm it’s you' });
    if (await reauth.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await page.fill('#reauth-password', STAFF_PASSWORD);
      await page.fill('#reauth-code', await freshTotp(ACCOUNTS.super.totp));
      await reauth.getByRole('button', { name: 'Confirm' }).click();
    }
    await expect(page.getByTestId(`staff-row-${email}`)).toBeVisible();
    const mail = await latestEmail(page, email, 'invite', started);
    expect(mail.body).not.toContain(STAFF_KEY);

    const invitee = await freshContext(browser);
    await invitee.page.goto(linkIn(mail.body));
    await expect(invitee.page.getByText('you are joining as')).toContainText('Editor');
    const password = `copper tide ${Date.now()} willow`;
    await invitee.page.fill('#new-password', password);
    await invitee.page.fill('#confirm-password', password);
    await invitee.page.fill('#invite-staff-key', 'tnn-WRONG0-WRONG0-WRONG0-WRONG0-WR');
    await invitee.page.getByRole('button', { name: 'Create my account' }).click();
    await expect(notice(invitee.page)).toContainText('Staff Access Key was not accepted');
    await invitee.page.fill('#invite-staff-key', STAFF_KEY);
    await invitee.page.getByRole('button', { name: 'Create my account' }).click();
    await expect(invitee.page.getByRole('heading', { name: 'Account ready' })).toBeVisible();

    // First sign-in: Editors must enroll.
    await enterStaffKey(invitee.page);
    await invitee.page.fill('#staff-email', email);
    await invitee.page.fill('#staff-password', password);
    await invitee.page.getByRole('button', { name: 'Sign in' }).click();
    await expect(invitee.page.getByRole('heading', { name: 'Set up Google Authenticator' })).toBeVisible();
    await expect(invitee.page.getByRole('img', { name: /QR code/ })).toBeVisible();
    await noOverflow(invitee.page);
    const secret = (await invitee.page.getByTestId('totp-secret').innerText()).replace(/\s/g, '');
    await invitee.page.fill('#enroll-code', totpAt(secret, Math.floor(Date.now() / 30_000)));
    await invitee.page.getByRole('button', { name: 'Turn on two-step verification' }).click();
    await expect(invitee.page.getByTestId('recovery-codes').locator('code')).toHaveCount(10);
    const codes = (await invitee.page.getByTestId('recovery-codes').locator('code').allInnerTexts()).map((c) => c.trim());
    await expect(invitee.page.getByRole('button', { name: 'Continue to the newsroom' })).toBeDisabled();
    await invitee.page.getByLabel('I have stored these recovery codes somewhere safe').check();
    await invitee.page.getByRole('button', { name: 'Continue to the newsroom' }).click();
    await invitee.page.waitForURL(`**${ADMIN}/dashboard`);
    await expect(invitee.page.getByTestId('console-identity')).toContainText('E2E Invitee');

    // Sign out, then sign in with a recovery code; the same code is refused the second time.
    await invitee.page.getByRole('button', { name: /sign out/i }).click();
    await invitee.page.getByRole('dialog').getByRole('button', { name: /sign out/i }).click();
    await invitee.page.waitForURL(/reason=signed-out/);
    for (const expectSuccess of [true, false]) {
      await enterStaffKey(invitee.page);
      await invitee.page.fill('#staff-email', email);
      await invitee.page.fill('#staff-password', password);
      await invitee.page.getByRole('button', { name: 'Sign in' }).click();
      await invitee.page.getByRole('button', { name: 'Use a recovery code' }).click();
      await invitee.page.fill('#mfa-code', codes[0]!);
      await invitee.page.getByRole('button', { name: 'Verify' }).click();
      if (expectSuccess) {
        await invitee.page.waitForURL(`**${ADMIN}/dashboard`);
        await invitee.context.clearCookies();
      } else {
        await expect(notice(invitee.page)).toContainText('was not accepted');
      }
    }
    await invitee.context.close();

    // Super Admin archives the test account; the role came from the server, not the browser.
    const list = (await (await page.request.get(`${ADMIN}/api/staff/staff`)).json()) as { staff: { id: string; email: string; role: string }[] };
    const created = list.staff.find((m) => m.email === email)!;
    expect(created.role).toBe('EDITOR');
    const archive = await post(page, `${ADMIN}/api/staff/set-status`, { userId: created.id, status: 'archived', reason: 'E2E cleanup' });
    expect([200, 403]).toContain(archive.status());
  });

  test('revoking a user’s sessions signs them out immediately', async ({ page, browser }) => {
    const victim = await freshContext(browser);
    await staffSignIn(victim.page, 'journalist');
    await signIn(page, 'super');
    const list = (await (await page.request.get(`${ADMIN}/api/staff/staff`)).json()) as { staff: { id: string; email: string }[] };
    const journalist = list.staff.find((m) => m.email === ACCOUNTS.journalist.email)!;
    await page.goto(`${ADMIN}/staff`);
    await page.getByTestId(`staff-row-${ACCOUNTS.journalist.email}`).getByRole('button', { name: 'Manage' }).click();
    await page.getByRole('button', { name: 'Sign out everywhere' }).click();
    const reauth = page.getByRole('dialog', { name: 'Confirm it’s you' });
    if (await reauth.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await page.fill('#reauth-password', STAFF_PASSWORD);
      await page.fill('#reauth-code', await freshTotp(ACCOUNTS.super.totp));
      await reauth.getByRole('button', { name: 'Confirm' }).click();
    }
    await expect(page.getByText('Sessions signed out.')).toBeVisible();
    expect(journalist.id).toBeTruthy();
    const res = await content(victim.page, 'listArticles', [{}]);
    expect(res.status()).toBe(401);
    await victim.page.goto(`${ADMIN}/dashboard`);
    await expect(victim.page).toHaveURL(/reason=signin/);
    await victim.context.close();
    forgetSession('journalist');
  });

  test('a staff key cannot be used to read content and grants expire with sign-in', async ({ page }) => {
    await page.goto(ADMIN);
    const gate = await post(page, `${ADMIN}/api/auth/gate`, { key: STAFF_KEY });
    expect(gate.status()).toBe(200);
    expect((await content(page, 'listArticles', [{}])).status(), 'a gate grant is not a session').toBe(401);
    expect((await page.request.get(`${ADMIN}/api/staff/keys`)).status()).toBe(401);
  });
});
