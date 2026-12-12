import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { ADMIN, BASE, STAFF_MODE, signIn, type TestRole } from './auth';

/**
 * Rich-text body: the editor's new tools (table, embed, image, find & replace, full screen, mobile "More" menu) and
 * what readers get after publishing (sanitised tables, privacy-friendly embeds, responsive body images; anything
 * outside the allow-list stripped). Creates one uniquely named QA story and deletes it at the end.
 */
test.skip(!STAFF_MODE, 'Needs the seeded preview staff accounts (E2E_STAFF_* variables)');
test.skip(/nextnews\.online/i.test(BASE), 'Never runs against production');
test.describe.configure({ mode: 'serial', timeout: 180_000 });

const origin = new URL(BASE).origin;
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function call(page: Page, method: string, args: unknown[] = []) {
  const res = await page.request.post(`${ADMIN}/api/content`, { data: { method, args }, headers: { origin } });
  const body = (await res.json().catch(() => ({}))) as Json;
  return { status: res.status(), result: body.result as Json, error: body.error as string | undefined };
}

async function as(browser: Browser, role: TestRole, viewport?: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ baseURL: BASE, viewport });
  const page = await context.newPage();
  await signIn(page, role);
  return page;
}

const stamp = Date.now().toString(36);
const id = `qarte${stamp}`;
const slug = `qa-rich-text-${stamp}`;
const headline = `QA rich text story ${stamp}`;
const publicPath = `/news/news/${slug}`;

function article(body: string): Json {
  const now = new Date().toISOString();
  return {
    id, type: 'news', category: 'news', tags: [], authorId: 'desk-report', image: null, createdAt: now, updatedAt: now, origin: 'newsroom',
    versions: {
      en: {
        headline, excerpt: `${headline} excerpt`, body, status: 'draft', updatedAt: now,
        seo: { metaTitle: headline, metaDescription: 'QA meta description', slug, canonicalUrl: '', ogTitle: '', ogDescription: '', noIndex: false },
      },
    },
  };
}

let editor: Page;

test.beforeAll(async ({ browser }) => {
  editor = await as(browser, 'editor');
});

let uploaded: Json | undefined;

test.afterAll(async () => {
  await call(editor, 'deleteArticle', [id]);
  if (uploaded) {
    // Deleting removes the Cloudinary copy too; afterwards the private address is gone.
    expect((await call(editor, 'deleteMedia', [uploaded.id])).status).toBe(200);
    expect((await editor.request.get(`${ADMIN}/api/img/${uploaded.id}/w480`, { maxRedirects: 0 })).status()).toBe(404);
  }
});

test('editor toolbar inserts tables and embeds, finds and replaces, and goes full screen', async () => {
  expect((await call(editor, 'saveArticle', [article('<p>Dhaka traffic report.</p>'), 'QA'])).status).toBe(200);
  await editor.goto(`${ADMIN}/articles/${id}`);
  const surface = editor.locator('[role="textbox"][contenteditable]').first();
  await expect(surface).toContainText('Dhaka traffic report.');
  await surface.click();
  await editor.keyboard.press('End');

  editor.once('dialog', (d) => d.accept('2x2'));
  await editor.getByRole('button', { name: 'Insert table' }).first().click();
  await expect(surface.locator('table th')).toHaveCount(2);
  await expect(surface.locator('table tbody tr')).toHaveCount(2);

  editor.once('dialog', (d) => d.accept('https://youtu.be/dQw4w9WgXcQ'));
  await editor.getByRole('button', { name: 'Embed YouTube or Facebook' }).first().click();
  await expect(surface.locator('figure[data-embed="youtube"][data-id="dQw4w9WgXcQ"]')).toHaveCount(1);

  // Any other address is refused with an explanation (prompt, then alert).
  const messages: string[] = [];
  const answer = (d: import('@playwright/test').Dialog) => {
    messages.push(d.message());
    void d.accept(d.type() === 'prompt' ? 'https://evil.example/video' : undefined);
  };
  editor.on('dialog', answer);
  await editor.getByRole('button', { name: 'Embed YouTube or Facebook' }).first().click();
  await expect.poll(() => messages.length).toBe(2);
  editor.off('dialog', answer);
  expect(messages[1]).toContain('Only YouTube videos and public Facebook');
  await expect(surface.locator('figure[data-embed]')).toHaveCount(1);

  await editor.getByRole('button', { name: 'Find and replace' }).first().click();
  await editor.getByRole('textbox', { name: 'Find' }).fill('traffic');
  await expect(editor.getByText('1 found')).toBeVisible();
  await editor.getByRole('textbox', { name: 'Replace with' }).fill('weather');
  await editor.getByRole('button', { name: 'Replace all' }).click();
  await expect(surface).toContainText('Dhaka weather report.');

  await editor.getByRole('button', { name: 'Full screen' }).first().click();
  const box = await surface.boundingBox();
  expect(box!.height).toBeGreaterThan(400);
  await editor.keyboard.press('Escape');
  await expect(editor.getByRole('button', { name: 'Full screen' }).first()).toBeVisible();
});

test('mobile toolbar keeps the essentials and tucks the rest behind More', async ({ browser }) => {
  const phone = await as(browser, 'editor', { width: 390, height: 844 });
  await phone.goto(`${ADMIN}/articles/${id}`);
  await expect(phone.getByRole('button', { name: 'Bold' }).first()).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Insert table' }).first()).toBeHidden();
  await phone.getByRole('button', { name: 'More tools' }).first().click();
  await expect(phone.getByRole('button', { name: 'Insert table' }).first()).toBeVisible();
  expect(await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await phone.context().close();
});

test('a photo uploaded in the Media Library goes straight to Cloudinary and stays private until published', async () => {
  await editor.goto(`${ADMIN}/media`);
  const name = `qa-body-${stamp}.jpg`;
  const direct = editor.waitForResponse((r) => r.url().startsWith('https://api.cloudinary.com/') && r.request().method() === 'POST');
  const started = Date.now();
  await editor.getByTestId('media-upload-input').setInputFiles({ name, mimeType: 'image/jpeg', buffer: readFileSync(`${process.env.REPO_DIR ?? '.'}/public/images/photos/campus.jpg`) });
  expect((await direct).status()).toBe(200);
  await expect(editor.getByText(/1 file uploaded/)).toBeVisible({ timeout: 30_000 });
  console.log(`browser upload to visible in library: ${Date.now() - started} ms`);
  const media = (await call(editor, 'listMedia', [{ kind: 'image', search: `qa-body-${stamp}` }])).result as Json[];
  uploaded = media.find((m) => String(m.src).startsWith('/img/'));
  expect(uploaded, 'uploaded image is a Cloudinary asset').toBeTruthy();
  // Staff can see the draft image; readers cannot until a published story uses it.
  expect((await editor.request.get(`${ADMIN}/api/img/${uploaded!.id}/w480`, { maxRedirects: 0 })).status()).toBe(302);
  expect((await editor.request.get(`/img/${uploaded!.id}/w480`, { maxRedirects: 0 })).status()).toBe(404);
});

test('readers get sanitised tables, embeds and responsive body images; everything else is stripped', async ({ page }) => {
  const cloud = uploaded;
  const image = cloud ? `<figure><img src="/img/${cloud.id}/w1200" alt="QA body image"><figcaption>QA caption</figcaption></figure>` : '';
  const body = [
    '<p>Intro paragraph.</p>',
    image,
    '<table><thead><tr><th>District</th><th>Rain (mm)</th></tr></thead><tbody><tr><td>Sylhet</td><td>42</td></tr></tbody></table>',
    '<figure data-embed="youtube" data-id="dQw4w9WgXcQ"><p>YouTube</p></figure>',
    '<figure data-embed="facebook" data-url="https://www.facebook.com/nextnews/posts/123"><p>Facebook</p></figure>',
    '<iframe src="https://evil.example/frame"></iframe><script>window.__pwned = 1</script>',
    '<img src="https://evil.example/pixel.png" alt="x" onerror="window.__pwned = 2">',
  ].join('');
  const current = (await call(editor, 'getArticle', [id])).result;
  const saved = await call(editor, 'saveArticle', [{ ...current, versions: { en: { ...current.versions.en, body } } }, 'QA']);
  expect(saved.status).toBe(200);
  const stored = saved.result.versions.en.body as string;
  expect(stored).not.toContain('evil.example');
  expect(stored).not.toContain('<script');
  const fresh = (await call(editor, 'getArticle', [id])).result;
  expect((await call(editor, 'setVersionStatus', [id, 'en', 'published', null, fresh.versions.en.updatedAt])).status).toBe(200);

  await expect.poll(async () => (await page.goto(publicPath, { waitUntil: 'commit' }))?.status(), { timeout: 15_000 }).toBe(200);
  await page.waitForLoadState('domcontentloaded');
  await expect(page.getByRole('cell', { name: 'Sylhet' })).toBeVisible();
  await expect(page.locator('iframe[src^="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"]')).toHaveCount(1);
  await expect(page.locator('iframe[src^="https://www.facebook.com/plugins/post.php?href="]')).toHaveCount(1);
  expect(await page.locator('iframe[src*="evil.example"], img[src*="evil.example"]').count()).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  if (cloud) {
    const img = page.locator('img[alt="QA body image"]');
    await expect(img).toHaveAttribute('srcset', new RegExp(`/img/${cloud.id}/w480 480w`));
    await expect(img).toHaveAttribute('loading', 'lazy');
    // The published body image is served to readers (redirect to the signed Cloudinary URL).
    const res = await page.request.get(`/img/${cloud.id}/w480`, { maxRedirects: 0 });
    expect(res.status()).toBe(302);
  } else {
    console.log('No Cloudinary image in the preview Media Library; body-image checks skipped');
  }
});
