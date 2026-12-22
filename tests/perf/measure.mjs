/**
 * Measures one running `next start` server on an isolated Linux machine: CPU time and memory from /proc, database
 * statements from pg_stat_statements, and what a browser requests. Never point it at a public site.
 *
 *   node tests/perf/measure.mjs <label> <server pid> <base url> <app dir> <database url>
 *
 * Signs in with the shared test keys (ADMIN_ACCESS_KEY, ADMIN_SUPER_KEY) for the newsroom scenario.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [label, pid, base, dir, db] = process.argv.slice(2);
if (!/^http:\/\/localhost:\d+$/.test(base)) throw new Error('Local servers only');
const ADMIN = process.env.ADMIN_PATH;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cpuMs = () => {
  const f = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' ');
  return (Number(f[11]) + Number(f[12])) * 10; // 100 ticks per second
};
const rssMb = () => Math.round(Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))[1]) / 1024);
const threads = () => Number(/Threads:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))[1]);
const sql = (q) => execFileSync('psql', [db, '-Atc', q], { encoding: 'utf8' }).trim();
const files = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).length;
const stored = () => files(`${dir}/.next/server/app`) + files(`${dir}/.next/cache`);

const result = { label, atStart: { rssMb: rssMb(), threads: threads(), cpuMs: cpuMs() } };

async function scenario(name, work) {
  sql('select pg_stat_statements_reset()');
  const before = { cpu: cpuMs(), files: stored(), t: Date.now() };
  const extra = (await work()) ?? {};
  await sleep(500); // background regeneration
  const [queries, rows] = sql("select coalesce(sum(calls),0), coalesce(sum(rows),0) from pg_stat_statements where query ilike '%records%'").split('|').map(Number);
  result[name] = { cpuMs: cpuMs() - before.cpu, wallMs: Date.now() - before.t - 500, recordQueries: queries, recordRows: rows, filesWritten: stored() - before.files, ...extra };
  console.log(name, JSON.stringify(result[name]));
}
const get = async (path, headers = {}) => {
  const res = await fetch(base + path, { headers, redirect: 'manual' });
  const body = await res.arrayBuffer();
  return { status: res.status, cache: res.headers.get('x-nextjs-cache'), bytes: body.byteLength, type: res.headers.get('content-type'), text: () => Buffer.from(body).toString() };
};

const xml = (await get('/sitemap.xml')).text();
const articles = [...xml.matchAll(/<loc>https?:\/\/[^/<]+([^<]*\/news\/[^<]+)<\/loc>/g)].map((m) => m[1]);
if (articles.length < 80) throw new Error(`Only ${articles.length} articles in the sitemap`);

await scenario('articlesFirstRender', async () => { for (const p of articles.slice(0, 80)) await get(p); return { pages: 80 }; });
await scenario('articlesCached', async () => {
  const hits = {};
  for (let i = 0; i < 400; i += 1) { const r = await get(articles[i % 80]); hits[r.cache] = (hits[r.cache] ?? 0) + 1; }
  return { requests: 400, cache: hits };
});
await scenario('searches', async () => { for (let i = 0; i < 60; i += 1) await get(`/search?q=${['dhaka', 'budget', 'cricket', 'bank'][i % 4]}`); return { requests: 60 }; });
await scenario('unknownUrls', async () => {
  const status = {};
  for (let i = 0; i < 100; i += 1) for (const p of [`/scan-${i}`, `/probe-${i}.php`]) { const r = await get(p); status[r.status] = (status[r.status] ?? 0) + 1; }
  return { requests: 200, status };
});

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
await scenario('homepageVisit', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  let requests = 0; let prefetches = 0; let bytes = 0;
  page.on('request', (r) => { if (r.url().startsWith(base)) { requests += 1; if (r.headers()['next-router-prefetch']) prefetches += 1; } });
  page.on('requestfinished', async (r) => { if (r.url().startsWith(base)) bytes += (await r.sizes().catch(() => null))?.responseBodySize ?? 0; });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } });
  await page.waitForLoadState('networkidle');
  await sleep(1500);
  await page.close();
  return { requests, prefetches, kilobytes: Math.round(bytes / 1024) };
});

await scenario('draftSaves', async () => {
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
    if (!r.ok()) throw new Error(`${method}: ${r.status()}`);
    return (await r.json()).result;
  };
  const now = new Date().toISOString();
  const id = `perf${Date.now()}`;
  let story = { id, type: 'news', category: 'news', tags: [], authorId: 'desk-report', image: null, createdAt: now, updatedAt: now, origin: 'newsroom', versions: { en: { headline: 'Perf draft', excerpt: 'x', body: '<p>x</p>', status: 'draft', updatedAt: now, seo: { metaTitle: 'x', metaDescription: 'x', slug: id, canonicalUrl: '', ogTitle: '', ogDescription: '', noIndex: false } } } };
  const pages = ['/', '/bn', '/news', '/business', ...articles.slice(0, 16)];
  let rendered = 0;
  for (let i = 0; i < 5; i += 1) {
    story.versions.en.excerpt = `edit ${i}`;
    story = await call('saveArticle', [story, 'perf']);
    for (const p of pages) if ((await get(p)).cache !== 'HIT') rendered += 1;
  }
  await call('deleteArticle', [id]);
  await page.close();
  return { saves: 5, pageViews: pages.length * 5, viewsNotFromCache: rendered };
});
await browser.close();

await scenario('threeMinutesOfTraffic', async () => {
  const pages = ['/', '/bn', '/news', '/business', ...articles.slice(0, 8)];
  let stale = 0; let views = 0;
  for (const end = Date.now() + 180_000; Date.now() < end; await sleep(5000)) {
    for (const p of pages) { views += 1; if ((await get(p)).cache !== 'HIT') stale += 1; }
  }
  return { pageViews: views, viewsNotFromCache: stale };
});

await scenario('imageOptimizer', async () => {
  const html = (await get('/')).text();
  const urls = [...new Set([...html.matchAll(/\/_next\/image\?url=([^&"]+)&amp;w=\d+/g)].map((m) => m[1]))].slice(0, 12);
  let kilobytes = 0; const types = {};
  for (const u of urls) { const r = await get(`/_next/image?url=${u}&w=1200&q=75`, { accept: 'image/avif,image/webp,*/*' }); kilobytes += r.bytes / 1024; types[r.type] = (types[r.type] ?? 0) + 1; }
  return { images: urls.length, kilobytes: Math.round(kilobytes), types };
});

result.atEnd = { rssMb: rssMb(), threads: threads(), cpuMs: cpuMs() };
writeFileSync(`perf-${label}.json`, JSON.stringify(result, null, 2));
