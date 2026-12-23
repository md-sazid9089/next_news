/**
 * Compares landmark geometry between the reference site and the clone.
 *   node tests/visual/geometry.mjs [width] [cloneUrl]
 * Landmarks are located by visible text so the same probe works on both DOMs.
 */
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const width = Number(process.argv[2] ?? 1440);
const cloneUrl = process.argv[3] ?? 'http://localhost:3000/';
const executablePath = existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined;

const HEADINGS = ['Top News', 'Spotlight', 'Opinion', 'Business', 'Sports', 'Entertainment', 'Feature', 'News From Your Area', "Editor's Pick", 'In Case You Missed It', 'In Pictures', 'Follow Us'];

async function probe(url) {
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--host-resolver-rules=MAP *.cloudinary.com ~NOTFOUND'] });
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto(url, { waitUntil: 'networkidle', timeout: 90_000 }).catch(() => {});
  for (let y = 0; y < 12_000; y += 800) { await page.evaluate((t) => scrollTo(0, t), y); await page.waitForTimeout(60); }
  await page.evaluate(() => scrollTo(0, 0));
  const data = await page.evaluate((headings) => {
    const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
    const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const byText = (t) => [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,a,span,button')].find((e) => visible(e) && e.textContent.trim().toLowerCase() === t.toLowerCase() && e.children.length <= 1);
    const out = {};
    for (const h of headings) out[`heading:${h}`] = rect(byText(h));
    const leadTitle = [...document.querySelectorAll('h1')].find((e) => visible(e) && e.getBoundingClientRect().width > 300);
    out['lead:title'] = rect(leadTitle);
    const leadCol = leadTitle?.closest('section');
    out['lead:column'] = rect(leadCol);
    out['lead:image'] = rect(leadCol?.querySelector('img'));
    const topCol = byText('Top News')?.closest('section');
    out['topnews:column'] = rect(topCol);
    out['topnews:firstThumb'] = rect(topCol?.querySelector('img'));
    const imgs = [...document.querySelectorAll('img')].filter((i) => visible(i));
    const ads = imgs.filter((i) => Math.round(i.getBoundingClientRect().width) === 300 && i.getBoundingClientRect().top + scrollY < 1400);
    out['rail:firstAd'] = rect(ads[0]);
    out['header:navRule'] = rect([...document.querySelectorAll('nav')].find((n) => visible(n) && /news/i.test(n.textContent) && n.getBoundingClientRect().top < 400));
    out['page:height'] = { h: document.documentElement.scrollHeight };
    return out;
  }, HEADINGS);
  await browser.close();
  return data;
}

const original = await probe('https://www.thedailystar.net/');
const clone = await probe(cloneUrl);
const rows = [];
for (const key of Object.keys(original)) {
  const o = original[key]; const c = clone[key];
  const fmt = (r) => (r ? ['x', 'y', 'w', 'h'].filter((k) => k in r).map((k) => `${k}${r[k]}`).join(' ') : '—');
  const delta = o && c ? ['x', 'y', 'w', 'h'].filter((k) => k in o && k in c).map((k) => `${k}${c[k] - o[k] >= 0 ? '+' : ''}${c[k] - o[k]}`).join(' ') : 'n/a';
  rows.push(`| ${key} | ${fmt(o)} | ${fmt(c)} | ${delta} |`);
}
const table = `| Landmark (${width}px) | Original | Clone | Delta |\n|---|---|---|---|\n${rows.join('\n')}\n`;
mkdirSync('research/measurements', { recursive: true });
writeFileSync(`research/measurements/geometry-${width}.md`, table);
console.log(table);
