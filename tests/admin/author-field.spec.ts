import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { ADMIN, BASE, ISOLATED, LEGACY_MODE, STAFF_MODE, signIn } from './auth';

/** The Author field of the Article Editor. Added authors stay in the database, so these run on throwaway targets only. */
test.skip(!LEGACY_MODE && !STAFF_MODE, 'Needs sign-in credentials for a test newsroom');
test.skip(!ISOLATED, 'Adds authors, which cannot be removed again: isolated test sites only');
test.describe.configure({ mode: 'serial' });

const post = (request: APIRequestContext, method: string, args: unknown[]) =>
  request.post(`${ADMIN}/api/content`, { data: { method, args }, headers: { origin: new URL(BASE).origin } });
const authorNames = async (request: APIRequestContext) => ((await (await post(request, 'listAuthors', [])).json()) as { result: { name: string }[] }).result.map((a) => a.name);
const field = (page: Page) => page.getByRole('combobox', { name: 'Author' });
/** Names differ per run and per project, and contain letters only. */
const tag = () => [...Date.now().toString(26)].map((c) => String.fromCharCode(97 + parseInt(c, 26))).join('');

test('Super Admin types a new name, adds it with Enter, and unsaved text survives', async ({ page, browser }) => {
  await signIn(page);
  await page.goto(`${ADMIN}/articles/new`);
  await expect(field(page)).toHaveValue('TNN Desk');
  const headline = `QA author story ${tag()}`;
  await page.getByRole('textbox', { name: /Headline/ }).first().fill(headline);
  await page.locator('[contenteditable="true"]').first().fill('Unsaved body text');

  const name = `Qa Author ${tag()}`;
  await field(page).fill(`  ${name}  `);
  await expect(page.getByRole('option', { name: `Add author “${name}”` })).toBeVisible();
  await field(page).press('Enter');
  await expect(field(page)).toHaveValue(name);
  await expect(page.getByRole('textbox', { name: /Headline/ }).first()).toHaveValue(headline);
  await expect(page.locator('[contenteditable="true"]').first()).toHaveText('Unsaved body text');
  expect((await authorNames(page.request)).filter((n) => n === name)).toHaveLength(1);

  // Same name in another case: no second author is offered or created, and Enter selects the existing one.
  await field(page).fill(name.toUpperCase());
  await expect(page.getByRole('option', { name: /Add author/ })).toHaveCount(0);
  await field(page).press('Enter');
  await expect(field(page)).toHaveValue(name);

  // Saved, reopened and published: the credit is on the story, and the author has a page.
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.waitForURL(/\/articles\/n(?!ew$)[a-z0-9]+$/);
  const id = page.url().split('/').pop()!;
  const reader = await browser.newContext();
  try {
    await page.reload();
    await expect(field(page)).toHaveValue(name);
    await page.goto(`${ADMIN}/articles`);
    await expect(page.getByRole('cell', { name }).first()).toBeVisible();
    expect((await post(page.request, 'setVersionStatus', [id, 'en', 'published'])).status()).toBe(200);
    const pub = await reader.newPage();
    const slug = headline.toLowerCase().replace(/ /g, '-');
    await expect.poll(async () => (await pub.goto(`/news/news/${slug}`))?.status(), { timeout: 10_000 }).toBe(200);
    await pub.getByRole('link', { name, exact: true }).click();
    await expect(pub.getByRole('heading', { level: 1 })).toHaveText(name);
    await expect(pub.getByRole('link', { name: headline }).first()).toBeVisible();
    expect((await pub.goto('/author/nobody-at-all'))?.status()).toBe(404);
  } finally {
    await post(page.request, 'deleteArticle', [id]);
    await reader.close();
  }
});

test('adds a Bangla name from the list, and finds built-in authors in Bangla', async ({ page }) => {
  await signIn(page);
  await page.goto(`${ADMIN}/articles/new`);
  const name = `মোঃ পরীক্ষক ${[...String(Date.now())].map((d) => String.fromCharCode(0x0995 + Number(d))).join('')}`;
  await field(page).fill(name);
  await page.getByRole('option', { name: `Add author “${name}”` }).click();
  await expect(field(page)).toHaveValue(name);
  await page.reload();
  await field(page).fill('নাদিয়া রহমান');
  await field(page).press('Enter');
  await expect(field(page)).toHaveValue('Nadia Rahman');
  await field(page).fill(name);
  await expect(page.getByRole('option', { name })).toHaveCount(1);
  // Leaving without choosing keeps the selected author.
  await field(page).fill('half typed');
  await page.getByRole('textbox', { name: 'Headline prefix' }).focus();
  await expect(field(page)).toHaveValue('Nadia Rahman');
  expect(await authorNames(page.request)).not.toContain('half typed');
});

test('the server refuses empty, invalid and duplicate names, also when sent at the same moment', async ({ page }) => {
  await signIn(page);
  for (const bad of ['', '   ', '<script>', 42, null, { name: 'x' }]) expect((await post(page.request, 'createAuthor', [bad])).status(), JSON.stringify(bad)).toBe(400);
  for (const same of ['tnn desk', 'নাদিয়া রহমান']) expect((await post(page.request, 'createAuthor', [same])).status()).toBe(409);
  const name = `Qa Twin ${tag()}`;
  const codes = await Promise.all([name, name.toLowerCase(), ` ${name} `].map(async (n) => (await post(page.request, 'createAuthor', [n])).status()));
  expect(codes.sort()).toEqual([200, 409, 409]);
});

test('a name added elsewhere meanwhile is selected, and a failed request keeps the typed name', async ({ page }) => {
  await signIn(page);
  await page.goto(`${ADMIN}/articles/new`);
  await expect(field(page)).toHaveValue('TNN Desk');
  const name = `Qa Elsewhere ${tag()}`;
  expect((await post(page.request, 'createAuthor', [name])).status()).toBe(200);
  await field(page).fill(name.toLowerCase());
  await field(page).press('Enter');
  await expect(field(page)).toHaveValue(name);

  await page.route('**/api/content', (route) => (route.request().postData()?.includes('createAuthor') ? route.abort() : route.continue()));
  await field(page).fill('Qa Offline');
  await field(page).press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'did not respond' })).toBeVisible();
  await expect(field(page)).toHaveValue('Qa Offline');
});

test('the list fits a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.goto(`${ADMIN}/articles/new`);
  await field(page).fill('Someone New');
  const row = page.getByRole('option', { name: /Add author/ });
  await row.scrollIntoViewIfNeeded();
  const box = (await row.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('editors and journalists can choose but never add authors', async ({ page }) => {
  test.skip(!STAFF_MODE, 'Roles need staff sign-in');
  for (const role of ['editor', 'journalist'] as const) {
    await page.context().clearCookies();
    await signIn(page, role);
    expect((await post(page.request, 'createAuthor', ['Qa Forbidden'])).status()).toBe(403);
    await page.goto(`${ADMIN}/articles/new`);
    await field(page).fill('Qa Forbidden');
    await expect(page.getByRole('option', { name: /Add author/ })).toHaveCount(0);
    await expect(page.getByText('No matching author.')).toBeVisible();
    await field(page).fill('nadia');
    await field(page).press('Enter');
    await expect(field(page)).toHaveValue('Nadia Rahman');
  }
});
