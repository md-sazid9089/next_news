import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { ADMIN, BASE, LEGACY_MODE, STAFF_MODE, signIn } from './auth';

/**
 * Database-backed newsroom tests: persistence, publishing rules, sanitising,
 * scheduling, conflicts and media. They write data, so they refuse to run against
 * the production site, and they clean up what they create.
 */

test.skip(!LEGACY_MODE && !STAFF_MODE, 'Set ADMIN_ACCESS_KEY/ADMIN_SUPER_KEY (legacy) or the E2E_STAFF_* variables (staff) to run backend tests');
test.skip(/nextnews\.online/i.test(BASE), 'Backend tests write data and never run against production');
test.describe.configure({ mode: 'serial' });

async function api<T = unknown>(request: APIRequestContext, method: string, args: unknown[], expectStatus = 200): Promise<T> {
  const res = await request.post(`${ADMIN}/api/content`, { data: { method, args }, headers: { origin: new URL(BASE).origin } });
  expect(res.status(), `${method}: ${await res.text()}`).toBe(expectStatus);
  return ((await res.json()) as { result: T }).result;
}

interface Version { headline: string; excerpt: string; body: string; status: string; updatedAt: string; seo: Record<string, unknown> }
interface Article { id: string; updatedAt: string; versions: Record<string, Version> }

/**
 * Admin writes expire the cached pages at once, but Vercel's CDN still answers one more request with the previous copy
 * (`x-vercel-cache: STALE`) while it stores the regenerated page. Measured on preview, 2 s after a write: request 1
 * REVALIDATED (fresh), request 2 STALE (previous version), request 3 onwards HIT (fresh), whichever client sends them.
 * So one reader seeing the new page does not mean the next one will. The check loads the page in the browser until it
 * has the expected status, in the reader's own session and in a brand-new one, bounded at 5 s (observed: under 2 s).
 */
async function reaches(page: Page, url: string, expected: number, timeout = 5_000) {
  // The status is known once the browser commits the navigation; waiting for the full load would make a slow machine's
  // rendering, not the site, use up the time. Content checks that follow still wait for the page.
  const load = (p: Page) =>
    expect
      .poll(async () => (await p.goto(url, { waitUntil: 'commit' }))?.status(), { message: `${url} -> ${expected}`, timeout, intervals: [250, 500, 1_000] })
      .toBe(expected);
  await load(page);
  const fresh = await page.context().browser()!.newContext();
  try {
    await load(await fresh.newPage());
  } finally {
    await fresh.close();
  }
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
    await reaches(pub, url, 200);
    await expect(pub.getByRole('heading', { level: 1 })).toContainText(headline);
    await expect(pub.getByText('Safe paragraph')).toBeVisible();
    expect(await pub.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    const html = await pub.content();
    expect(html).not.toMatch(/onclick="alert|javascript:alert|onerror=/);

    // The Bangla draft stays private; Bangla readers get a clear "not yet in Bangla" notice linking to the English story,
    // never English text presented as the Bangla article.
    await pub.goto(`/bn${url}`);
    await expect(pub.getByTestId('translation-missing')).toBeVisible();
    await expect(pub.getByRole('link', { name: `Read in English: ${headline}` })).toBeVisible();
    expect(await pub.content()).not.toContain(bnHeadline);

    // Listings and search pick it up without a rebuild.
    // /en restores the English preference that the Bangla visit above remembered.
    await pub.goto(`/en/search?q=${stamp}`);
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

    // Unpublishing removes both languages, and republishing brings the story straight back, for a reader who had it open
    // and for a new one.
    await api(page.request, 'setVersionStatus', [id, 'en', 'draft']);
    await api(page.request, 'setVersionStatus', [id, 'bn', 'draft']);
    await reaches(pub, url, 404);
    await reaches(pub, `/bn${url}`, 404);
    await reader.clearCookies();
    await api(page.request, 'setVersionStatus', [id, 'en', 'published']);
    await reaches(pub, url, 200);
    await expect(pub.getByRole('heading', { level: 1 })).toContainText(headline);
  } finally {
    await api(page.request, 'deleteArticle', [id]).catch(() => undefined);
    await reader.close();
  }
  expect(await api<Article | null>(page.request, 'getArticle', [id])).toBeNull();
});

/** A cached page left over from before a go-live is replaced within this; without the go-live expiry it lasts ~a minute. */
const GO_LIVE_TIMEOUT = 10_000;

test('scheduled stories go live at their time, per language, without any admin action', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signIn(page);
  const stamp = Date.now();
  const id = `qs${stamp}`;
  const url = `/news/news/qa-scheduled-story-${stamp}`;
  const headline = `QA scheduled ${stamp}`;
  const bnHeadline = `QA নির্ধারিত ${stamp}`;
  const reader = await browser.newContext();
  const pub = await reader.newPage();
  const until = (time: number) => page.waitForTimeout(Math.max(0, time - Date.now()));
  try {
    await api(page.request, 'saveArticle', [newArticle(id, `qa-scheduled-story-${stamp}`, headline, '<p>Scheduled body</p>', bnHeadline), 'QA create']);
    const enAt = Date.now() + 15_000;
    const bnAt = enAt + 15_000;
    const scheduled = await api<Article>(page.request, 'setVersionStatus', [id, 'en', 'scheduled', new Date(enAt).toISOString()]);
    expect(scheduled.versions.en!.status).toBe('scheduled');
    await api(page.request, 'setVersionStatus', [id, 'bn', 'scheduled', new Date(bnAt).toISOString()]);

    // Nothing leaks early, and the early visits leave cached 404s behind...
    expect((await pub.goto(url))?.status()).toBe(404);
    expect((await pub.goto(`/bn${url}`))?.status()).toBe(404);
    await reader.clearCookies();

    // ...which are replaced when the English version's time comes, not when they would have expired a minute later.
    // Pages rendered before a go-live are cached until it (rounded up to the second); the request that finds one expired
    // still gets it once (STALE) while it regenerates. Measured over HTTP: STALE at +1.8 s, the story at +3.1 s.
    await until(enAt);
    await reaches(pub, url, 200, GO_LIVE_TIMEOUT);
    await expect(pub.getByText('Scheduled body')).toBeVisible();
    // The Bangla version keeps its own time: until then, Bangla readers get the "not yet in Bangla" notice.
    await reaches(pub, `/bn${url}`, 200, GO_LIVE_TIMEOUT);
    await expect(pub.getByTestId('translation-missing')).toBeVisible();
    expect(await pub.content()).not.toContain(bnHeadline);

    await until(bnAt);
    await expect
      .poll(async () => { await pub.goto(`/bn${url}`); return pub.getByRole('heading', { level: 1 }).textContent(); }, { timeout: GO_LIVE_TIMEOUT, intervals: [250, 500, 1_000] })
      .toContain(bnHeadline);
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
});

test('media uploads are stored, served and protected, and deleting one reaches every reader', async ({ page, browser }) => {
  await signIn(page);
  // 1x1 transparent PNG.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const res = await page.request.post(`${ADMIN}/api/content`, {
    multipart: { file: { name: 'qa-pixel.png', mimeType: 'image/png', buffer: png } },
    headers: { origin: new URL(BASE).origin },
  });
  expect(res.status(), await res.text()).toBe(200);
  const asset = ((await res.json()) as { result: { id: string; src: string; width: number } }).result;
  const stamp = Date.now();
  const id = `qm${stamp}`;
  const url = `/news/news/qa-media-story-${stamp}`;
  const reader = await browser.newContext();
  const pub = await reader.newPage();
  try {
    expect(asset.src).toMatch(/^\/media\/up-[a-f0-9-]+\.png$/);
    expect(asset.width).toBe(1);
    const file = await page.request.get(asset.src);
    expect(file.status()).toBe(200);
    expect(file.headers()['content-type']).toBe('image/png');
    expect(Buffer.compare(await file.body(), png)).toBe(0);
    // Browsers keep the file but check back on every use; shared caches (the CDN) keep nothing.
    expect(file.headers()['cache-control']).toBe('private, no-cache');
    const etag = file.headers()['etag']!;
    expect((await page.request.get(asset.src, { headers: { 'if-none-match': etag } })).status()).toBe(304);

    // A story shows the upload straight from /media, not through the image optimiser, whose CDN copies outlive a deletion.
    const story = newArticle(id, `qa-media-story-${stamp}`, `QA media story ${stamp}`, '<p>Media body</p>');
    Object.assign(story, { image: { mediaId: asset.id, src: asset.src, alt: `QA pixel ${stamp}`, caption: '', credit: '' } });
    await api(page.request, 'saveArticle', [story, 'QA create']);
    await api(page.request, 'setVersionStatus', [id, 'en', 'published']);
    await reaches(pub, url, 200);
    const img = pub.locator(`img[alt="QA pixel ${stamp}"]`).first();
    await expect(img).toHaveAttribute('src', asset.src);
    const loadedWidth = () => img.evaluate((el: HTMLImageElement) => (el.complete ? el.naturalWidth : -1));
    await expect.poll(loadedWidth).toBe(1);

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

    // An image still used by a story cannot be deleted; it is replaced there first.
    await api(page.request, 'deleteMedia', [asset.id], 409);
    const current = await api<Article>(page.request, 'getArticle', [id]);
    await api(page.request, 'saveArticle', [{ ...current, image: null }, 'QA remove image']);
    // Deleting it then reaches a reader who already has it in their browser cache.
    await api(page.request, 'deleteMedia', [asset.id]);
    expect((await pub.goto(asset.src))?.status()).toBe(404);
  } finally {
    await api(page.request, 'deleteArticle', [id]).catch(() => undefined);
    await api(page.request, 'deleteMedia', [asset.id]).catch(() => undefined);
    await reader.close();
  }
  expect((await page.request.get(asset.src)).status()).toBe(404);
  // A newly published story can fill the homepage lead. As with reaches(), a fresh
  // response can precede a stale one. Check both before handing off to reader tests.
  await expect.poll(async () => {
    for (let i = 0; i < 2; i++) {
      const home = await page.request.get('/');
      if (home.status() !== 200 || (await home.text()).includes(asset.src)) return false;
    }
    return true;
  }, { timeout: 15_000, intervals: [500, 1_000] }).toBe(true);
});
