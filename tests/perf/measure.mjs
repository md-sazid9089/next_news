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
  result[name] = { cpuMs: cpuMs() - before.cpu, wallMs: Date.now() - before.t - 500, recordQueries: queries, recordRows: rows, filesWritten: stored() - before.files, rssMb: rssMb(), ...extra };
  console.log(name, JSON.stringify(result[name]));
}
const get = async (path, headers = {}) => {
  const res = await fetch(base + path, { headers, redirect: 'manual' });
  const body = await res.arrayBuffer();
  return { status: res.status, cache: res.headers.get('x-nextjs-cache'), bytes: body.byteLength, type: res.headers.get('content-type'), text: () => Buffer.from(body).toString() };
};

/** Milliseconds at the middle and the slow end of a list of durations. */
const spread = (list) => {
  const s = [...list].sort((a, b) => a - b);
  const at = (p) => Math.round(s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)] * 10) / 10;
  return { p50: at(0.5), p95: at(0.95), p99: at(0.99) };
};
/** The same address `times` times, one after the other; `gap` keeps requests from sharing one database check. */
async function repeat(path, times, gap = 0) {
  const ms = []; let bytes = 0; const status = {};
  for (let i = 0; i < times; i += 1) {
    const t = performance.now();
    const r = await get(path);
    ms.push(performance.now() - t);
    bytes = r.bytes; status[r.status] = (status[r.status] ?? 0) + 1;
    if (gap) await sleep(gap);
  }
  return { requests: times, status, bytes, ms: spread(ms) };
}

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
for (const [name, path] of [['homepageEn', '/'], ['homepageBn', '/bn'], ['category', '/news'], ['articleEn', articles[0]], ['articleBn', `/bn${articles[0]}`]]) {
  await get(path);
  await scenario(`${name}Warm`, () => repeat(path, 200));
}
await scenario('searchesSpaced', () => repeat('/search?q=dhaka', 40, 300));
await scenario('imageAddressesSpaced', () => repeat('/img/cl-00000000-0000-4000-8000-000000000001/w640', 40, 300));
await scenario('unknownUrls', async () => {
  const status = {};
  for (let i = 0; i < 100; i += 1) for (const p of [`/scan-${i}`, `/probe-${i}.php`]) { const r = await get(p); status[r.status] = (status[r.status] ?? 0) + 1; }
  return { requests: 200, status };
});

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
await scenario('homepageVisit', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  let requests = 0; let prefetches = 0; let bytes = 0; const kinds = {}; const seen = new Set(); let repeated = 0;
  page.on('request', (r) => { if (r.url().startsWith(base)) { requests += 1; kinds[r.resourceType()] = (kinds[r.resourceType()] ?? 0) + 1; if (seen.has(r.url())) repeated += 1; seen.add(r.url()); if (r.headers()['next-router-prefetch']) prefetches += 1; } });
  page.on('requestfinished', async (r) => { if (r.url().startsWith(base)) bytes += (await r.sizes().catch(() => null))?.responseBodySize ?? 0; });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } });
  await page.waitForLoadState('networkidle');
  await sleep(1500);
  await page.close();
  return { requests, prefetches, kinds, repeated, kilobytes: Math.round(bytes / 1024) };
});

let signedIn;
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
  signedIn = { page, call, story };
  return { saves: 5, pageViews: pages.length * 5, viewsNotFromCache: rendered };
});
await scenario('dashboard', async () => {
  const ms = [];
  for (let i = 0; i < 20; i += 1) { const t = performance.now(); await signedIn.call('getDashboard', []); ms.push(performance.now() - t); }
  return { requests: 20, ms: spread(ms) };
});
await scenario('publishAndUnpublish', async () => {
  const id = `perfpub${Date.now()}`;
  const seen = [];
  const story = structuredClone(signedIn.story);
  Object.assign(story, { id }); Object.assign(story.versions.en, { headline: `Perf ${id}` }); story.versions.en.seo.slug = id;
  await signedIn.call('saveArticle', [story, 'perf']);
  for (let i = 0; i < 5; i += 1) {
    for (const [status, wanted] of [['published', true], ['draft', false]]) {
      await signedIn.call('setVersionStatus', [id, 'en', status]);
      const t = performance.now();
      while ((await get('/news')).text().includes(`Perf ${id}`) !== wanted) { if (performance.now() - t > 20_000) throw new Error(`Still not ${status}`); await sleep(20); }
      seen.push(performance.now() - t);
    }
  }
  await signedIn.call('deleteArticle', [id]);
  return { changes: 10, msUntilReadersSeeIt: spread(seen) };
});
await browser.close();

await scenario('twoMinutesOfTraffic', async () => {
  const pages = ['/', '/bn', '/news', '/business', ...articles.slice(0, 8)];
  let stale = 0; let views = 0;
  for (const end = Date.now() + 130_000; Date.now() < end; await sleep(5000)) {
    for (const p of pages) { views += 1; if ((await get(p)).cache !== 'HIT') stale += 1; }
  }
  return { pageViews: views, viewsNotFromCache: stale };
});

// One visitor, bot or monitor that asks for the homepage every 30 seconds, as seen in production.
await scenario('tenMinutesOfPolling', async () => {
  let requests = 0;
  for (const end = Date.now() + 630_000; Date.now() < end; await sleep(30_000)) { await get('/'); requests += 1; }
  return { requests };
});
await scenario('oneIdleMinute', async () => { await sleep(60_000); });

await scenario('imageOptimizer', async () => {
  const html = (await get('/')).text();
  const urls = [...new Set([...html.matchAll(/\/_next\/image\?url=([^&"]+)&amp;w=\d+/g)].map((m) => m[1]))].slice(0, 12);
  let kilobytes = 0; const types = {};
  for (const u of urls) { const r = await get(`/_next/image?url=${u}&w=1200&q=75`, { accept: 'image/avif,image/webp,*/*' }); kilobytes += r.bytes / 1024; types[r.type] = (types[r.type] ?? 0) + 1; }
  return { images: urls.length, kilobytes: Math.round(kilobytes), types };
});

result.atEnd = { rssMb: rssMb(), threads: threads(), cpuMs: cpuMs() };
writeFileSync(`perf-${label}.json`, JSON.stringify(result, null, 2));
