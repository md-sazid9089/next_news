import { readFileSync } from 'node:fs';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { ADMIN, BASE, ISOLATED, LEGACY_MODE, STAFF_MODE, signIn } from './auth';

/**
 * Self-hosted `next start` behaviour: which newsroom writes expire cached public pages, how links prefetch, and how
 * unknown addresses are answered. Reads Next's own `x-nextjs-cache` header, so it only runs on an isolated server.
 */
test.skip(!ISOLATED || (!LEGACY_MODE && !STAFF_MODE), 'Isolated server with test sign-in only');
test.describe.configure({ mode: 'serial', timeout: 120_000 });

const origin = new URL(BASE).origin;
interface Article { id: string; category: string; breaking?: unknown; versions: Record<string, { headline: string; status: string; updatedAt: string; seo: Record<string, unknown> }> }

async function api<T = Article>(request: APIRequestContext, method: string, args: unknown[]): Promise<T> {
  const res = await request.post(`${ADMIN}/api/content`, { data: { method, args }, headers: { origin } });
  expect(res.status(), `${method}: ${await res.text()}`).toBe(200);
  return ((await res.json()) as { result: T }).result;
}

function draft(id: string): Article {
  const now = new Date().toISOString();
  const version = (h: string) => ({
    headline: h, excerpt: `${h} excerpt`, body: `<p>${h} body</p>`, status: 'draft', updatedAt: now,
    seo: { metaTitle: h, metaDescription: 'QA', slug: `story-${id}`, canonicalUrl: '', ogTitle: '', ogDescription: '', noIndex: false },
  });
  return { id, type: 'news', category: 'news', tags: [], authorId: 'desk-report', image: null, createdAt: now, updatedAt: now, origin: 'newsroom', versions: { en: version(`QA fresh ${id}`), bn: version(`কিউএ ${id}`) } } as unknown as Article;
}

/** A reader without cookies. */
async function read(page: Page, path: string) {
  const res = await page.request.get(path, { headers: { cookie: '' } });
  return { status: res.status(), cache: res.headers()['x-nextjs-cache'], html: await res.text() };
}

test('only writes readers can see expire public pages; every kind of change reaches them without a redeploy', async ({ page, browser }, info) => {
  test.skip(info.project.name !== 'desktop', 'Runs once');
  await signIn(page);
  const reader = await (await browser.newContext()).newPage();
  const id = `qf${Date.now()}`;
  const path = (category = 'news', slug = `story-${id}`) => `/${category}/news/${slug}`;
  const warm = async (p: string) => expect.poll(async () => (await read(reader, p)).cache, { timeout: 10_000 }).toBe('HIT');
  const shows = (p: string, status: number, text = '') =>
    expect.poll(async () => { const r = await read(reader, p); return r.status === status && r.html.includes(text); }, { message: `${p} -> ${status} ${text}`, timeout: 10_000 }).toBe(true);
  try {
    await warm('/');
    await warm('/bn');
    let story = await api(page.request, 'saveArticle', [draft(id), 'QA']);
    story.versions.en!.headline += ' again';
    story = await api(page.request, 'saveArticle', [story, 'QA']);
    expect((await read(reader, '/')).cache, 'draft saves leave the homepage cached').toBe('HIT');
    expect((await read(reader, '/bn')).cache).toBe('HIT');
    await shows(path(), 404);

    await api(page.request, 'setVersionStatus', [id, 'en', 'published']);
    await shows(path(), 200, `QA fresh ${id}`);
    await shows('/news', 200, `QA fresh ${id}`);
    await shows('/sitemap.xml', 200, `story-${id}`);
    await api(page.request, 'setVersionStatus', [id, 'bn', 'published']);
    await shows(`/bn${path()}`, 200, `কিউএ ${id}`);

    // Edited headline.
    story = await api(page.request, 'getArticle', [id]);
    story.versions.en!.headline = `QA renamed ${id}`;
    story = await api(page.request, 'saveArticle', [story, 'QA']);
    await shows(path(), 200, `QA renamed ${id}`);

    // New address: the old one stops working.
    for (const v of Object.values(story.versions)) v.seo.slug = `moved-${id}`;
    story = await api(page.request, 'saveArticle', [story, 'QA']);
    await shows(path('news', `moved-${id}`), 200, `QA renamed ${id}`);
    await shows(path(), 404);

    // New section.
    story.category = 'business';
    story = await api(page.request, 'saveArticle', [story, 'QA']);
    await shows(path('business', `moved-${id}`), 200, `QA renamed ${id}`);
    await shows('/business', 200, `QA renamed ${id}`);
    await shows(path('news', `moved-${id}`), 404);

    // Unpublish, then delete.
    await api(page.request, 'setVersionStatus', [id, 'en', 'draft']);
    await shows(path('business', `moved-${id}`), 404);
    await api(page.request, 'deleteArticle', [id]);
    await shows(`/bn${path('business', `moved-${id}`)}`, 404);
  } finally {
    await page.request.post(`${ADMIN}/api/content`, { data: { method: 'deleteArticle', args: [id] }, headers: { origin } });
    await reader.context().close();
  }
});

test('a second server process on the same disk sees a publish at once', async ({ page, playwright }, info) => {
  const second = process.env.SECOND_BASE_URL;
  test.skip(!second || info.project.name !== 'desktop', 'Needs a second server started beside the first');
  await signIn(page);
  const other = await playwright.request.newContext({ baseURL: second });
  const id = `qs${Date.now()}`;
  // Search is rendered for every request, so it shows what that process knows, not a stored page.
  const found = async () => (await (await other.get(`/search?q=${id}`)).text()).includes(`QA fresh ${id}`);
  try {
    expect(await found()).toBe(false);
    await api(page.request, 'saveArticle', [draft(id), 'QA']);
    expect(await found(), 'drafts stay private').toBe(false);
    await api(page.request, 'setVersionStatus', [id, 'en', 'published']);
    expect(await found(), 'published').toBe(true);
    await api(page.request, 'setVersionStatus', [id, 'en', 'draft']);
    expect(await found(), 'unpublished').toBe(false);
  } finally {
    await page.request.post(`${ADMIN}/api/content`, { data: { method: 'deleteArticle', args: [id] }, headers: { origin } });
    await other.dispose();
  }
});

test('links are prefetched when pointed at, not when they scroll into view', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Needs a pointer');
  const prefetches: string[] = [];
  page.on('request', (r) => { if (r.headers()['next-router-prefetch']) prefetches.push(r.url()); });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 50)); } });
  await page.waitForTimeout(1_000);
  expect(prefetches).toEqual([]);
  await page.getByRole('contentinfo').locator('a[href="/about-us"]').first().hover();
  await expect.poll(() => prefetches.length).toBeGreaterThan(0);
});

test('unknown addresses share one 404 page per language and the internal admin route stays hidden', async ({ request }) => {
  for (const path of ['/wp-login.php', '/.env', '/no-such-section', '/news/no-such-topic', '/a/b/c/d/e', '/tnn-console-internal', '/tnn-console-internal/dashboard']) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(404);
  }
  expect((await request.get('/bn/no-such-section')).status()).toBe(404);
  // The second unknown address is answered from the first one's cached page.
  expect((await request.get(`/unknown-${Date.now()}`)).headers()['x-nextjs-cache']).toBe('HIT');
  for (const path of ['/sitemap.xml', '/news-sitemap.xml', '/robots.txt', '/manifest.webmanifest', '/api/health', '/branding/favicon.ico']) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
});

test('without Cloudinary, an ordinary photo is still stored and served whole', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Runs once');
  await signIn(page);
  const photo = readFileSync(`${process.env.REPO_DIR ?? '.'}/public/images/photos/campus.jpg`);
  const res = await page.request.post(`${ADMIN}/api/content`, { multipart: { file: { name: 'qa-photo.jpg', mimeType: 'image/jpeg', buffer: photo } }, headers: { origin } });
  expect(res.status(), await res.text()).toBe(200);
  const asset = ((await res.json()) as { result: { id: string; src: string } }).result;
  try {
    expect(Buffer.compare(await (await page.request.get(asset.src)).body(), photo)).toBe(0);
  } finally {
    await api(page.request, 'deleteMedia', [asset.id]);
  }
});
