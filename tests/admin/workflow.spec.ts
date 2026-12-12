import { expect, test, type Browser, type Page } from '@playwright/test';
import { ADMIN, BASE, STAFF_MODE, signIn, type TestRole } from './auth';

/**
 * Phase 2 editorial workflow against a preview with the seeded E2E staff accounts:
 * journalist submits → editor requests changes → journalist corrects and resubmits → editor approves the exact reviewed
 * text → public page; plus direct-publish refusal, payload tampering, revisions, notifications and breaking news.
 * Creates one uniquely named QA story and deletes it at the end.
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

async function as(browser: Browser, role: TestRole): Promise<Page> {
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await signIn(page, role);
  return page;
}

const stamp = Date.now().toString(36);
const id = `qawf${stamp}`;
const slug = `qa-workflow-${stamp}`;
const headline = `QA workflow story ${stamp}`;
const publicPath = `/news/news/${slug}`;

function article(text: string): Json {
  const now = new Date().toISOString();
  return {
    id, type: 'news', category: 'news', tags: [], authorId: 'desk-report', image: null, createdAt: now, updatedAt: now, origin: 'newsroom',
    versions: {
      en: {
        headline, excerpt: `${headline} excerpt`, body: `<p>${text}</p>`, status: 'draft', updatedAt: now,
        seo: { metaTitle: headline, metaDescription: 'QA meta description', slug, canonicalUrl: '', ogTitle: '', ogDescription: '', noIndex: false },
      },
    },
  };
}

let journalist: Page;
let editor: Page;

test.beforeAll(async ({ browser }) => {
  journalist = await as(browser, 'journalist');
  editor = await as(browser, 'editor');
});

test.afterAll(async ({ browser }) => {
  const admin = await as(browser, 'super');
  await call(admin, 'deleteArticle', [id]);
});

test('journalist writes and submits, but cannot publish or schedule', async () => {
  const created = await call(journalist, 'saveArticle', [article('First draft.'), 'QA']);
  expect(created.status).toBe(200);
  const tampered = await call(journalist, 'saveArticle', [{ ...created.result, versions: { en: { ...created.result.versions.en, status: 'published' } } }, 'QA']);
  expect(tampered.status).toBe(403);
  expect((await call(journalist, 'setVersionStatus', [id, 'en', 'published'])).status).toBe(403);
  expect((await call(journalist, 'setVersionStatus', [id, 'en', 'scheduled', new Date(Date.now() + 3_600_000).toISOString()])).status).toBe(403);
  const submitted = await call(journalist, 'setVersionStatus', [id, 'en', 'ready']);
  expect(submitted.status).toBe(200);
  expect(submitted.result.versions.en.status).toBe('ready');
});

test('editor sees the submission in the queue and notifications, and must give feedback to send it back', async () => {
  const queue = await call(editor, 'listQueue');
  expect(queue.result.some((a: Json) => a.id === id && a.versions.en.status === 'ready')).toBe(true);
  const notes = await call(editor, 'listNotifications');
  expect(notes.result.some((n: Json) => n.articleId === id && n.kind === 'submitted')).toBe(true);
  expect((await call(editor, 'setVersionStatus', [id, 'en', 'changes_requested'])).status).toBe(400);
  const sent = await call(editor, 'setVersionStatus', [id, 'en', 'changes_requested', null, null, 'Add the minister\'s quote.']);
  expect(sent.status).toBe(200);
  expect(sent.result.versions.en.reviewNote).toBe('Add the minister\'s quote.');
});

test('journalist sees the feedback, cannot rewrite it, corrects and resubmits', async () => {
  const notes = await call(journalist, 'listNotifications');
  expect(notes.result.some((n: Json) => n.articleId === id && n.kind === 'changes_requested')).toBe(true);
  const current = (await call(journalist, 'getArticle', [id])).result;
  expect(current.versions.en.status).toBe('changes_requested');
  const edited = { ...current, versions: { en: { ...current.versions.en, body: '<p>Corrected with the quote.</p>', reviewNote: 'forged' } } };
  const saved = await call(journalist, 'saveArticle', [edited, 'QA']);
  expect(saved.status).toBe(200);
  expect(saved.result.versions.en.reviewNote).toBe('Add the minister\'s quote.');
  expect(saved.result.versions.en.updatedAt).not.toBe(current.versions.en.updatedAt);
  expect((await call(journalist, 'setVersionStatus', [id, 'en', 'ready'])).status).toBe(200);
  const revisions = await call(journalist, 'listRevisions', [id]);
  expect(revisions.result.length).toBeGreaterThanOrEqual(1);
});

test('editor can only publish the exact text they reviewed', async ({ page }) => {
  const reviewed = (await call(editor, 'getArticle', [id])).result;
  // The writer edits after the editor opened it…
  const latest = (await call(journalist, 'getArticle', [id])).result;
  expect((await call(journalist, 'saveArticle', [{ ...latest, versions: { en: { ...latest.versions.en, body: '<p>Unreviewed late change.</p>' } } }, 'QA'])).status).toBe(200);
  // …so publishing the stale copy is refused,
  const stale = await call(editor, 'setVersionStatus', [id, 'en', 'published', null, reviewed.versions.en.updatedAt]);
  expect(stale.status).toBe(409);
  // and publishing what is on screen now succeeds.
  const fresh = (await call(editor, 'getArticle', [id])).result;
  const started = Date.now();
  const published = await call(editor, 'setVersionStatus', [id, 'en', 'published', null, fresh.versions.en.updatedAt]);
  expect(published.status).toBe(200);
  console.log(`publish call: ${Date.now() - started} ms`);
  await expect.poll(async () => (await page.goto(publicPath, { waitUntil: 'commit' }))?.status(), { timeout: 10_000 }).toBe(200);
  console.log(`public page reachable after: ${Date.now() - started} ms`);
  await expect(page.getByText('Unreviewed late change.')).toBeVisible();
  const og = await page.locator('meta[property="og:type"]').getAttribute('content');
  expect(og).toBe('article');
});

test('breaking news: writer requests, only an editor turns it on and off', async ({ page }) => {
  const current = (await call(journalist, 'getArticle', [id])).result;
  expect(current.versions.en.status).toBe('published');
  // Journalists cannot touch a published story at all, so the editor raises the request on their behalf here;
  // the request flag itself is covered by the unit-level rules. Journalists can never activate it:
  expect((await call(journalist, 'setBreaking', [id, true])).status).toBe(403);
  const on = await call(editor, 'setBreaking', [id, true, new Date(Date.now() + 3_600_000).toISOString()]);
  expect(on.status).toBe(200);
  expect(on.result.breaking.active).toBe(true);
  await expect.poll(async () => { await page.goto('/', { waitUntil: 'domcontentloaded' }); const banner = page.getByTestId('breaking-banner'); return (await banner.count()) ? banner.innerText() : ''; }, { timeout: 15_000 }).toContain(headline);
  const off = await call(editor, 'setBreaking', [id, false]);
  expect(off.status).toBe(200);
  await expect.poll(async () => { await page.goto('/', { waitUntil: 'domcontentloaded' }); return page.getByTestId('breaking-banner').count(); }, { timeout: 15_000 }).toBe(0);
});
