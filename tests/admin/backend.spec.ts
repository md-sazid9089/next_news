import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

/**
 * Database-backed newsroom tests: persistence, publishing rules, sanitising,
 * scheduling, conflicts and media. They write data, so they refuse to run against
 * the production site, and they clean up what they create.
 */
const ADMIN = process.env.ADMIN_PATH ?? '/newsroom-desk-dev';
const KEY1 = process.env.ADMIN_ACCESS_KEY;
const KEY2 = process.env.ADMIN_SUPER_KEY;
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';

test.skip(!KEY1 || !KEY2, 'Set ADMIN_ACCESS_KEY and ADMIN_SUPER_KEY to run backend tests');
test.skip(/nextnews\.online/i.test(BASE), 'Backend tests write data and never run against production');
test.describe.configure({ mode: 'serial' });

async function signIn(page: Page) {
  await page.goto(ADMIN);
  await page.fill('#admin-key', KEY1!);
  await page.getByRole('button', { name: 'Verify access key' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm Super Admin access' })).toBeVisible();
  await page.fill('#admin-key', KEY2!);
  await page.getByRole('button', { name: 'Open console' }).click();
  await page.waitForURL(`**${ADMIN}/dashboard`);
}

async function api<T = unknown>(request: APIRequestContext, method: string, args: unknown[], expectStatus = 200): Promise<T> {
  const res = await request.post(`${ADMIN}/api/content`, { data: { method, args }, headers: { origin: new URL(BASE).origin } });
  expect(res.status(), `${method}: ${await res.text()}`).toBe(expectStatus);
  return ((await res.json()) as { result: T }).result;
}

interface Version { headline: string; excerpt: string; body: string; status: string; updatedAt: string; seo: Record<string, unknown> }
interface Article { id: string; updatedAt: string; versions: Record<string, Version> }

/**
 * Admin writes invalidate the CDN cache, but Next.js applies `revalidatePath` from a route handler just after the
 * response is sent, so the very next request can still get the previous copy for well under a second (measured on
 * Vercel: stale at 0.16 s, fresh at 0.68 s). Public-visibility checks therefore allow a bounded 5 seconds.
 */
async function statusOf(page: Page, url: string, expected: number) {
  // Poll the HTTP status with the reader's own cookies (no rendering), then load the page and require the same status.
  await expect.poll(async () => (await page.request.get(url)).status(), { timeout: 5_000, intervals: [250, 500, 1_000] }).toBe(expected);
  expect((await page.goto(url))?.status()).toBe(expected);
}

function newArticle(id: string, slug: string, headline: string, body: string, bnHeadline?: string): Article {
  const now = new Date().toISOString();
  const version = (h: string): Version => ({
    headline: h, excerpt: `${h} excerpt`, body, status: 'draft', updatedAt: now,
    seo: { metaTitle: h, metaDescription: 'QA meta', slug, canonicalUrl: '', ogTitle: '', ogDescription: '', noIndex: false },
  });
  return {
    id, type: 'news', category: 'news', tags: [], authorId: 'desk-report', image: null, createdAt: now, updatedAt: now, origin: 'newsroom',
    versions: { en: version(headline), ...(bnHeadline ? { bn: version(bnHeadline) } : {}) },
  } as unknown as Article;
}

test('content API rejects anonymous and cross-site requests', async ({ request, page }) => {
  const anon = await request.post(`${ADMIN}/api/content`, { data: { method: 'listArticles', args: [{}] }, headers: { origin: new URL(BASE).origin } });
  expect(anon.status()).toBe(401);
  await signIn(page);
  const cross = await page.request.post(`${ADMIN}/api/content`, { data: { method: 'listArticles', args: [{}] }, headers: { origin: 'https://evil.example' } });
  expect(cross.status()).toBe(403);
  const unknown = await page.request.post(`${ADMIN}/api/content`, { data: { method: 'constructor', args: [] }, headers: { origin: new URL(BASE).origin } });
  expect(unknown.status()).toBe(400);
});

test('publishing, drafts, sanitising and unpublishing reach the public site', async ({ page, browser }) => {
  await signIn(page);
  const stamp = Date.now();
  const id = `qa${stamp}`;
  const slug = `qa-backend-story-${stamp}`;
  const headline = `QA backend story ${stamp}`;
  const bnHeadline = `QA খসড়া ${stamp}`;
  const body = '<p onclick="alert(1)">Safe paragraph <a href="javascript:alert(1)">bad link</a> <a href="https://example.com">good link</a></p><script>window.__xss = 1</script><img src=x onerror="window.__xss=2">';
  const url = `/news/news/${slug}`;
  const reader = await browser.newContext();
  const pub = await reader.newPage();

  try {
    let saved = await api<Article>(page.request, 'saveArticle', [newArticle(id, slug, headline, body, bnHeadline), 'QA create']);
    expect(saved.versions.en!.body).not.toMatch(/script|onclick|onerror|javascript:|<img/i);
    expect(saved.versions.en!.body).toContain('<a href="https://example.com" rel="noopener noreferrer">');

    // Drafts are never public.
    expect((await pub.goto(url))?.status()).toBe(404);

    saved = await api<Article>(page.request, 'setVersionStatus', [id, 'en', 'published']);
    expect(saved.versions.en!.status).toBe('published');
    await statusOf(pub, url, 200);
    await expect(pub.getByRole('heading', { level: 1 })).toContainText(headline);
    await expect(pub.getByText('Safe paragraph')).toBeVisible();
    expect(await pub.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    const html = await pub.content();
    expect(html).not.toMatch(/onclick="alert|javascript:alert|onerror=/);

    // The Bangla draft stays private; Bangla readers get the published English story.
    await pub.goto(`/bn${url}`);
    await expect(pub.getByRole('heading', { level: 1 })).toContainText(headline);
    expect(await pub.content()).not.toContain(bnHeadline);

    // Listings and search pick it up without a rebuild.
    await pub.goto(`/search?q=${stamp}`);
    await expect(pub.getByRole('link', { name: headline }).first()).toBeVisible();

    // Persistence: a fresh admin request reads it back from the database.
    const fresh = await api<Article | null>(page.request, 'getArticle', [id]);
    expect(fresh?.versions.en?.headline).toBe(headline);

    // Bangla publishes independently: Bangla readers get the Bangla story, English readers keep the English one.
    await api(page.request, 'setVersionStatus', [id, 'bn', 'published']);
    await expect.poll(async () => { await pub.goto(`/bn${url}`); return pub.getByRole('heading', { level: 1 }).textContent(); }, { timeout: 5_000 }).toContain(bnHeadline);
    // Visiting /bn stores a Bangla preference, so check English as a reader without one.
    await reader.clearCookies();
    await pub.goto(url);
    await expect(pub.getByRole('heading', { level: 1 })).toContainText(headline);

    // Unpublishing removes it, and republishing brings it straight back.
    await api(page.request, 'setVersionStatus', [id, 'en', 'draft']);
    await api(page.request, 'setVersionStatus', [id, 'bn', 'draft']);
    await statusOf(pub, url, 404);
    await statusOf(pub, `/bn${url}`, 404);
    await api(page.request, 'setVersionStatus', [id, 'en', 'published']);
    await statusOf(pub, url, 200);
    await expect(pub.getByRole('heading', { level: 1 })).toContainText(headline);
  } finally {
    await api(page.request, 'deleteArticle', [id]).catch(() => undefined);
    await reader.close();
  }
  expect(await api<Article | null>(page.request, 'getArticle', [id])).toBeNull();
});

test('scheduled stories go live at their time without any admin action', async ({ page, browser }) => {
  await signIn(page);
  const stamp = Date.now();
  const id = `qs${stamp}`;
  const slug = `qa-scheduled-story-${stamp}`;
  const reader = await browser.newContext();
  try {
    await api(page.request, 'saveArticle', [newArticle(id, slug, `QA scheduled ${stamp}`, '<p>Scheduled body</p>'), 'QA create']);
    const at = new Date(Date.now() + 8_000).toISOString();
    const scheduled = await api<Article>(page.request, 'setVersionStatus', [id, 'en', 'scheduled', at]);
    expect(scheduled.versions.en!.status).toBe('scheduled');
    await page.waitForTimeout(10_000);
    const pub = await reader.newPage();
    expect((await pub.goto(`/news/news/${slug}`))?.status()).toBe(200);
    await expect(pub.getByText('Scheduled body')).toBeVisible();
  } finally {
    await api(page.request, 'deleteArticle', [id]).catch(() => undefined);
    await reader.close();
  }
});

test('a save based on a stale copy is rejected instead of overwriting', async ({ page }) => {
  await signIn(page);
  const id = `qc${Date.now()}`;
  try {
    const first = await api<Article>(page.request, 'saveArticle', [newArticle(id, `qa-conflict-${id}`, 'QA conflict original', '<p>x</p>'), 'QA create']);
    const editorA = structuredClone(first);
    const editorB = structuredClone(first);
    editorA.versions.en!.headline = 'Edited by A';
    await api(page.request, 'saveArticle', [editorA, 'A']);
    editorB.versions.en!.headline = 'Edited by B';
    await api(page.request, 'saveArticle', [editorB, 'B'], 409);
    expect((await api<Article>(page.request, 'getArticle', [id])).versions.en!.headline).toBe('Edited by A');
  } finally {
    await api(page.request, 'deleteArticle', [id]).catch(() => undefined);
  }
});

test('homepage drafts stay private until the layout is published', async ({ page, browser }) => {
  await signIn(page);
  const stamp = Date.now();
  const id = `qh${stamp}`;
  const headline = `QA homepage lead ${stamp}`;
  const original = await api<{ sections: Record<string, { slots: { articleId: string | null }[] }> }>(page.request, 'getHomepage', []);
  const reader = await browser.newContext();
  const pub = await reader.newPage();
  try {
    await api(page.request, 'saveArticle', [newArticle(id, `qa-homepage-${stamp}`, headline, '<p>Lead</p>'), 'QA create']);
    await api(page.request, 'setVersionStatus', [id, 'en', 'published']);
    const layout = structuredClone(original);
    layout.sections.lead!.slots[0]!.articleId = id;

    await api(page.request, 'saveHomepage', [layout, false]);
    await pub.goto('/');
    await expect(pub.getByText(headline)).toHaveCount(0);

    await api(page.request, 'saveHomepage', [layout, true]);
    await expect.poll(async () => { await pub.goto('/'); return pub.getByRole('link', { name: headline }).count(); }, { timeout: 5_000, intervals: [250, 500, 1_000] }).toBeGreaterThan(0);
    await expect(pub.getByRole('link', { name: headline }).first()).toBeVisible();
  } finally {
    await api(page.request, 'saveHomepage', [original, true]).catch(() => undefined);
    await api(page.request, 'deleteArticle', [id]).catch(() => undefined);
    await reader.close();
  }
  await pub.goto('/').catch(() => undefined);
});

test('media uploads are stored, served and protected', async ({ page }) => {
  await signIn(page);
  // 1x1 transparent PNG.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const res = await page.request.post(`${ADMIN}/api/content`, {
    multipart: { file: { name: 'qa-pixel.png', mimeType: 'image/png', buffer: png } },
    headers: { origin: new URL(BASE).origin },
  });
  expect(res.status(), await res.text()).toBe(200);
  const asset = ((await res.json()) as { result: { id: string; src: string; width: number } }).result;
  try {
    expect(asset.src).toMatch(/^\/media\/up-[a-f0-9-]+\.png$/);
    expect(asset.width).toBe(1);
    const file = await page.request.get(asset.src);
    expect(file.status()).toBe(200);
    expect(file.headers()['content-type']).toBe('image/png');
    expect(Buffer.compare(await file.body(), png)).toBe(0);

    // The stored location cannot be redirected through an edit.
    const edited = await api<{ src: string; alt: string }>(page.request, 'updateMedia', [{ ...asset, src: 'https://evil.example/x.png', alt: 'QA alt' }]);
    expect(edited.src).toBe(asset.src);
    expect(edited.alt).toBe('QA alt');

    // Content sniffing: a script renamed to .png is refused.
    const fake = await page.request.post(`${ADMIN}/api/content`, {
      multipart: { file: { name: 'evil.png', mimeType: 'image/png', buffer: Buffer.from('<script>alert(1)</script>') } },
      headers: { origin: new URL(BASE).origin },
    });
    expect(fake.status()).toBe(400);
  } finally {
    await api(page.request, 'deleteMedia', [asset.id]).catch(() => undefined);
  }
  expect((await page.request.get(asset.src)).status()).toBe(404);
});
