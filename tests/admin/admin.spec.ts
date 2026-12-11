import { expect, test, type Page } from '@playwright/test';

/**
 * Super Admin console tests. They need a server with admin sign-in configured and
 * the two keys supplied via ADMIN_ACCESS_KEY / ADMIN_SUPER_KEY (never committed).
 * ADMIN_PATH defaults to the development fallback path.
 */
const ADMIN = process.env.ADMIN_PATH ?? '/newsroom-desk-dev';
const KEY1 = process.env.ADMIN_ACCESS_KEY;
const KEY2 = process.env.ADMIN_SUPER_KEY;

test.skip(!KEY1 || !KEY2, 'Set ADMIN_ACCESS_KEY and ADMIN_SUPER_KEY to run admin tests');

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

async function signIn(page: Page) {
  await page.goto(ADMIN);
  await page.fill('#admin-key', KEY1!);
  await page.getByRole('button', { name: 'Verify access key' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm Super Admin access' })).toBeVisible();
  await page.fill('#admin-key', KEY2!);
  await page.getByRole('button', { name: 'Open console' }).click();
  await page.waitForURL(`**${ADMIN}/dashboard`);
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

async function openNav(page: Page) {
  const menu = page.getByRole('button', { name: 'Open navigation' });
  if (await menu.isVisible()) await menu.click();
}

test.describe('private entry and authentication', () => {
  test('internal segment and conventional admin paths are not reachable', async ({ request }) => {
    for (const path of ['/tnn-console-internal', '/tnn-console-internal/dashboard', '/admin']) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status(), path).toBe(404);
    }
  });

  test('console pages require a session', async ({ request }) => {
    const res = await request.get(`${ADMIN}/dashboard`, { maxRedirects: 0 });
    expect([302, 303, 307]).toContain(res.status());
    expect(res.headers().location).toContain(`${ADMIN}?reason=signin`);
  });

  test('sign-in page is not indexable and verifies keys in two steps', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(ADMIN);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await page.getByRole('button', { name: 'Verify access key' }).click();
    await expect(page.getByText('Enter the Admin Access Key.')).toBeVisible();
    await page.fill('#admin-key', 'definitely-not-the-key');
    await page.getByRole('button', { name: 'Verify access key' }).click();
    await expect(page.getByRole('alert').filter({ hasText: /was not accepted/ })).toBeVisible();
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).not.toContain('definitely-not-the-key');
    await signIn(page);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Good (morning|afternoon|evening)/);
    expect(errors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
  });

  test('super key is rejected before the access key step', async ({ request, baseURL }) => {
    const res = await request.post(`${ADMIN}/api/auth/super-key`, { data: { key: 'x' }, headers: { origin: baseURL! } });
    expect(res.status()).toBe(401);
    expect(await res.json()).toMatchObject({ error: 'step-required' });
  });
});

test.describe('console', () => {
  test.beforeEach(async ({ page }) => { await signIn(page); });

  const MODULES: [string, string | RegExp][] = [
    ['News & Articles', 'News & Articles'],
    ['Article Editor', 'Untitled article'],
    ['Publishing Queue', 'Publishing Queue'],
    ['Language Manager', 'Language Manager'],
    ['Homepage Manager', 'Homepage Manager'],
    ['Media Library', 'Media Library'],
    ['Categories & Tags', 'Categories & Tags'],
    ['Advertisements', 'Advertisements'],
    ['Analytics', 'Analytics'],
    ['SEO & Settings', 'SEO & Settings'],
    ['Security & Audit', 'Security & Audit'],
    ['Dashboard', /Good (morning|afternoon|evening)/],
  ];

  test('every module is reachable from the sidebar without errors or overflow', async ({ page }) => {
    const errors = trackErrors(page);
    for (const [link, heading] of MODULES) {
      await openNav(page);
      await page.getByRole('navigation').getByRole('link', { name: link, exact: true }).click();
      await expect(page.getByRole('heading', { level: 1 })).toContainText(heading);
      await openNav(page);
      await expect(page.getByRole('navigation').getByRole('link', { name: link, exact: true })).toHaveAttribute('aria-current', 'page');
      const close = page.getByRole('button', { name: 'Close navigation' });
      if (await close.isVisible()) await close.click();
      await page.waitForLoadState('networkidle');
      await noOverflow(page);
    }
    expect(errors).toEqual([]);
  });

  test('article create, validate, publish one language and delete', async ({ page }) => {
    await page.goto(`${ADMIN}/articles/new`);
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByText('Headline is required.')).toBeVisible();
    const headline = `QA story ${Date.now()}`;
    await page.getByRole('textbox', { name: /^Headline/ }).first().fill(headline);
    await page.getByLabel('Excerpt').fill('A short summary for testing.');
    await page.locator('[contenteditable="true"]').fill('Body text written by the automated test.');
    await page.getByLabel('Meta description').fill('Meta description for the QA story.');
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByText('Changes saved.')).toBeVisible();
    await expect(page).toHaveURL(/\/articles\/n[a-z0-9]+$/);

    const publishing = page.locator('#publishing');
    await page.waitForLoadState('networkidle');
    await expect(publishing.getByRole('button', { name: 'Publish' }).first()).toBeEnabled();
    await publishing.getByRole('button', { name: 'Publish' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Bangla version does not exist yet');
    await dialog.getByRole('button', { name: 'Publish now' }).click();
    await expect(page.getByText('English version published.')).toBeVisible();
    await expect(page.getByText('EN · Published')).toBeVisible();
    await expect(page.getByText('BN · Missing')).toBeVisible();

    await openNav(page);
    await page.getByRole('navigation').getByRole('link', { name: 'News & Articles', exact: true }).click();
    await page.getByRole('searchbox', { name: /search/i }).fill(headline);
    const row = page.getByRole('row').filter({ hasText: headline });
    await expect(row).toHaveCount(1);
    await row.getByRole('button', { name: /delete/i }).click();
    await page.getByRole('dialog').getByRole('button', { name: /delete/i }).click();
    await expect(page.getByText(/deleted/i).first()).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: headline })).toHaveCount(0);
  });

  test('unsaved changes are confirmed before leaving', async ({ page }) => {
    await page.goto(`${ADMIN}/articles/n1`);
    await page.getByRole('textbox', { name: /^Headline/ }).first().fill('Edited headline not saved');
    await expect(page.getByText('Unsaved changes')).toBeVisible();
    await openNav(page);
    await page.getByRole('navigation').getByRole('link', { name: 'Analytics', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(/unsaved/i);
    await dialog.getByRole('button', { name: /cancel|stay/i }).click();
    await expect(page).toHaveURL(/\/articles\/n1$/);
  });

  test('homepage manager tracks changes and publishes', async ({ page }) => {
    await page.goto(`${ADMIN}/homepage`);
    const first = page.getByTestId('hp-section').first();
    await first.getByRole('switch').click();
    await expect(page.getByText('Unsaved changes')).toBeVisible();
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByText('Homepage draft saved.')).toBeVisible();
    await page.getByRole('button', { name: 'Publish layout' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Publish layout' }).click();
    await expect(page.getByText('Homepage layout published.')).toBeVisible();

    // Changes persist in the database, so put the section back and republish.
    await first.getByRole('switch').click();
    await page.getByRole('button', { name: 'Publish layout' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Publish layout' }).click();
    await expect(page.getByText('Homepage layout published.').last()).toBeVisible();
  });

  test('language manager keeps publication independent', async ({ page }) => {
    await page.goto(`${ADMIN}/languages?article=n7`);
    await expect(page.getByText('Publishing English does not publish Bangla')).toBeVisible();
    await expect(page.locator('#col-en')).toContainText('Missing');
    await page.locator('#col-bn').getByRole('button', { name: /Publish/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
    await expect(page.locator('#col-bn')).toContainText('Published');
    await expect(page.locator('#col-en')).toContainText('Missing');

    // Changes persist in the database: return the Bangla draft to its starting state.
    const res = await page.request.post(`${ADMIN}/api/content`, {
      data: { method: 'setVersionStatus', args: ['n7', 'bn', 'draft'] },
      headers: { origin: new URL(page.url()).origin },
    });
    expect(res.status()).toBe(200);
  });

  test('error, empty and validation states render', async ({ page }) => {
    await page.goto(`${ADMIN}/articles?simulate=error`);
    await expect(page.getByRole('button', { name: /try again|retry/i })).toBeVisible();
    await page.goto(`${ADMIN}/media?simulate=empty`);
    await expect(page.getByText('No media yet')).toBeVisible();
    await page.goto(`${ADMIN}/settings`);
    await page.getByLabel('Site name').fill('');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByText('Site name is required.')).toBeVisible();
  });

  test('sign out ends the session', async ({ page }) => {
    await page.getByRole('button', { name: /sign out/i }).click();
    await page.getByRole('dialog').getByRole('button', { name: /sign out/i }).click();
    await page.waitForURL(/reason=signed-out/);
    await page.goto(`${ADMIN}/dashboard`);
    await expect(page).toHaveURL(/reason=signin/);
  });
});

test('public site does not link to or advertise the console', async ({ page, request }) => {
  await page.goto('/');
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
  expect(hrefs.some((h) => h.includes(ADMIN) || h.includes('tnn-console'))).toBe(false);
  for (const path of ['/robots.txt', '/sitemap.xml']) {
    const res = await request.get(path);
    if (res.ok()) expect(await res.text()).not.toMatch(new RegExp(`${ADMIN}|tnn-console`));
  }
});
