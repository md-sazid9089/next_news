/**
 * Counts Cloudinary use and times newsroom work on one local `next start` server whose database is far away. Run once per
 * version, with the same steps. Cloudinary is replaced by tests/ci/cloudinary-stand-in.mjs. Never point it at a public site.
 *
 *   node tests/perf/infrastructure.mjs delay <listen port> <round trip ms>          (a proxy that slows Postgres down)
 *   node tests/perf/infrastructure.mjs <label> <base url> <database url> <cloudinary log>
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';

const [label, base, db, log] = process.argv.slice(2);
if (label === 'delay') {
  const wait = Number(db) / 2;
  net.createServer((near) => {
    const far = net.connect(5432, 'localhost');
    for (const [from, to] of [[near, far], [far, near]]) {
      from.on('data', (chunk) => setTimeout(() => to.writable && to.write(chunk), wait));
      from.on('close', () => setTimeout(() => to.destroy(), wait));
      from.on('error', () => undefined);
    }
  }).listen(Number(base));
} else {
  if (!/^http:\/\/localhost:\d+$/.test(base)) throw new Error('Local servers only');
  const { chromium } = await import('@playwright/test');
  const ADMIN = process.env.ADMIN_PATH;
  const PHOTO = 'cl-00000000-0000-4000-8000-0000000000aa';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const sql = (q) => execFileSync('psql', [db, '-Atc', q], { encoding: 'utf8' }).trim();
  const fetched = () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).length : 0);
  const median = (list) => Math.round([...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]);
  const image = (variant, headers = {}) => fetch(`${base}/img/${PHOTO}/${variant}`, { redirect: 'manual', headers });
  const result = { label };

  const now = new Date().toISOString();
  const photo = { id: PHOTO, kind: 'image', title: 'Perf', src: `/img/${PHOTO}/w1200`, thumb: `/img/${PHOTO}/w480`, alt: '', caption: '', credit: '', width: 1600, height: 1000, sizeKb: 200, format: 'JPG', uploadedAt: now, usedIn: [], provider: 'cloudinary', cloud: { publicId: `tnn/preview/${PHOTO}`, version: 1 } };
  sql(`insert into records (key, kind, position, data, updated_at, created_at) values ('media:${PHOTO}', 'media', 0, '${JSON.stringify(photo)}', now(), now()) on conflict (key) do nothing`);

  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
  const page = await browser.newPage();
  await page.goto(base + ADMIN);
  await page.fill('#admin-key', process.env.ADMIN_ACCESS_KEY);
  await page.getByRole('button', { name: 'Verify access key' }).click();
  await page.getByRole('heading', { name: 'Confirm Super Admin access' }).waitFor();
  await page.fill('#admin-key', process.env.ADMIN_SUPER_KEY);
  await page.getByRole('button', { name: 'Open console' }).click();
  await page.waitForURL(`**${ADMIN}/dashboard`);
  const call = async (method, args) => {
    const r = await page.request.post(`${base}${ADMIN}/api/content`, { headers: { origin: base }, data: { method, args } });
    if (!r.ok()) throw new Error(`${method}: ${r.status()} ${await r.text()}`);
    return (await r.json()).result;
  };
  /** Milliseconds of each run, and the statements they sent to the database. */
  const timed = async (runs) => {
    sql('select pg_stat_statements_reset()');
    const ms = [];
    for (const run of runs) { const t = performance.now(); await run(); ms.push(performance.now() - t); }
    return { runs: runs.length, medianMs: median(ms), statementsEach: Math.round(Number(sql("select coalesce(sum(calls),0) from pg_stat_statements where query not ilike '%pg_stat_statements%'")) / runs.length * 10) / 10 };
  };

  const id = `infra${Date.now()}`;
  let story = { id, type: 'news', category: 'news', tags: [], authorId: 'desk-report', image: { src: photo.src, alt: 'Perf', caption: '', credit: '' }, createdAt: now, updatedAt: now, origin: 'newsroom', versions: { en: { headline: 'Infrastructure check', excerpt: 'x', body: '<p>x</p>', status: 'draft', updatedAt: now, seo: { metaTitle: 'x', metaDescription: 'x', slug: id, canonicalUrl: '', ogTitle: '', ogDescription: '', noIndex: false } } } };
  await call('getDashboard', []);
  result.saveDraft = await timed([0, 1, 2, 3, 4].map((i) => async () => { story.versions.en.excerpt = `edit ${i}`; story = await call('saveArticle', [story, 'perf']); }));
  if ((await image('og')).status !== 404) throw new Error('A draft photo is public');
  result.publishOrUnpublish = await timed(['published', 'draft', 'published', 'draft', 'published'].map((s) => () => call('setVersionStatus', [id, 'en', s])));
  await sleep(300);

  const before = fetched();
  let redirects = 0; let served = 0; let etag = null;
  for (let i = 0; i < 200; i += 1) {
    const r = await image('og', { 'user-agent': 'facebookexternalhit/1.1' });
    if (r.status === 302 && r.headers.get('location')?.startsWith('https://res.cloudinary.com/')) redirects += 1;
    else if (r.status === 200 && r.headers.get('content-type') === 'image/jpeg') served += (await r.arrayBuffer()).byteLength > 90_000 ? 1 : 0;
    else throw new Error(`Social preview: ${r.status}`);
    etag = r.headers.get('etag') ?? etag;
  }
  result.socialPreview = { crawlerVisits: 200, servedHere: served, cloudinaryRequests: redirects + fetched() - before };
  if (etag) result.socialPreview.unchangedAnswer = (await image('og', { 'if-none-match': etag })).status;
  result.readerPhoto = { status: (await image('w640')).status };

  await call('getDashboard', []);
  await sleep(45_000);
  result.dashboardAfterPause = await timed([() => call('getDashboard', [])]);
  result.dashboard = await timed([1, 2, 3, 4, 5].map(() => () => call('getDashboard', [])));

  await call('setVersionStatus', [id, 'en', 'draft']);
  result.afterUnpublish = { preview: (await image('og')).status, photo: (await image('w640')).status };
  await call('deleteArticle', [id]);
  if (Number(sql(`select count(*) from records where key = 'article:${id}'`)) !== 0) throw new Error('The deleted story is still stored');
  await browser.close();
  console.log(JSON.stringify(result, null, 1));
  if (result.afterUnpublish.preview !== 404 || result.afterUnpublish.photo !== 404) throw new Error('An unpublished photo is still public');
  if (label === 'after' && (result.socialPreview.cloudinaryRequests > 1 || result.socialPreview.servedHere !== 200 || result.socialPreview.unchangedAnswer !== 304)) throw new Error('Crawlers still reach Cloudinary');
  writeFileSync(`infra-${label}.json`, JSON.stringify(result));
}
