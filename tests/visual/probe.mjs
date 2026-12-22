import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { executablePath, measureLandmarks, measureTitles, openPage } from './lib.mjs';

const width = Number(process.argv[2] ?? 1440);
const outDir = process.argv[3] ?? 'research/measurements/v2';
const cloneUrl = process.argv[4] ?? 'http://localhost:3000/';
const frozenPath = `research/measurements/v2/frozen/original-${width}.json`;
const height = { 1920: 1080, 1440: 900, 1280: 800, 1024: 768, 768: 1024, 430: 932, 390: 844, 360: 800 }[width] ?? 900;

const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--host-resolver-rules=MAP *.cloudinary.com ~NOTFOUND'] });
// The reference is read from the frozen snapshot (the live site changes between loads); pass LIVE=1 to re-measure.
let o; let oTitles; let source;
if (existsSync(frozenPath) && !process.env.LIVE) {
  const frozen = JSON.parse(readFileSync(frozenPath, 'utf8'));
  o = frozen.landmarks; oTitles = frozen.titles; source = `frozen ${frozen.capturedAt}`;
} else {
  const page = await openPage(browser, 'https://www.thedailystar.net/', width, height, true);
  o = await measureLandmarks(page, true); oTitles = await measureTitles(page, true); source = 'live'; await page.close();
}
const cpage = await openPage(browser, cloneUrl, width, height, false);
const c = await measureLandmarks(cpage, false);
const cTitles = await measureTitles(cpage, false);
await cpage.close();
await browser.close();

// Y is reported relative to the landmark's own section so dynamic content above (ads) cannot skew deltas.
const SECTION = { 4: '4.section', 5: '5.promo', 6: '6.section', 7: '7.section', 8: '8.section', 9: '9.bar', 10: '10.row', 11: '10.row', 12: '12.section', 13: '13.section', 14: '14.footer' };
const rel = (data) => {
  const out = {};
  for (const [name, list] of Object.entries(data)) {
    const key = SECTION[name.split('.')[0]];
    const base = key && data[key]?.[0] ? data[key][0].y : 0;
    out[name] = list.map((v) => ({ ...v, y: +(v.y - base).toFixed(1) }));
  }
  return out;
};
const oAbs = o; const cAbs = c;
const oRel = rel(o); const cRel = rel(c);
const rows = ['| Landmark | # | Original (x,y w×h) | Clone (x,y w×h) | Δx | Δy | Δw | Δh | style Δ |', '|---|---|---|---|---|---|---|---|---|'];
const flags = [];
const f = (v) => `${v.x},${v.y} ${v.w}×${v.h}`;
for (const name of Object.keys(oRel)) {
  const a = oRel[name]; const b = cRel[name] ?? [];
  const n = Math.max(a.length, b.length);
  if (a.length !== b.length) rows.push(`| ${name} | count | ${a.length} | ${b.length} | | | | | **count differs** |`);
  for (let i = 0; i < Math.min(n, 12); i++) {
    const p = a[i]; const q = b[i];
    if (!p || !q) { rows.push(`| ${name} | ${i} | ${p ? f(p) : '—'} | ${q ? f(q) : '—'} | | | | | missing |`); continue; }
    const d = ['x', 'y', 'w', 'h'].map((k) => +(q[k] - p[k]).toFixed(1));
    const style = ['fs', 'lh', 'ls', 'fw', 'color'].filter((k) => p[k] !== q[k] && (k !== 'color' || name.includes('title') || name.includes('label') || name.includes('meta') || name.includes('link'))).map((k) => `${k}:${p[k]}→${q[k]}`).join(' ');
    const bad = d.some((v) => Math.abs(v) > 2);
    if (bad) flags.push({ name, i, d });
    rows.push(`| ${name} | ${i} | ${f(p)} | ${f(q)} | ${d.map((v) => (Math.abs(v) > 2 ? `**${v}**` : v)).join(' | ')} | ${style} |`);
  }
}
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/probe-${width}.json`, JSON.stringify({ source, original: oAbs, clone: cAbs, flags, titles: { original: oTitles, clone: cTitles } }, null, 1));
writeFileSync(`${outDir}/probe-${width}.md`, `# Landmark probe @${width} (reference: ${source})\n\n${rows.join('\n')}\n`);
// Section tops, heights and the gaps between consecutive sections.
const order = ['1.adBand', '2.header', '3.nav', '4.section', '5.promo.img', '6.section', '7.section', '8.section', '9.bar', '10.row', '12.section', '13.section', '14.footer'];
const secRows = ['| Section | orig y | clone y | orig h | clone h | Δh | orig gap above | clone gap above | Δgap |', '|---|---|---|---|---|---|---|---|---|'];
let po = null; let pc = null;
for (const k of order) {
  const p = oAbs[k]?.[0]; const q = cAbs[k]?.[0];
  if (!p || !q) continue;
  const go = po ? +(p.y - (po.y + po.h)).toFixed(1) : '';
  const gc = pc ? +(q.y - (pc.y + pc.h)).toFixed(1) : '';
  secRows.push(`| ${k} | ${p.y} | ${q.y} | ${p.h} | ${q.h} | ${(q.h - p.h).toFixed(1)} | ${go} | ${gc} | ${go === '' ? '' : (gc - go).toFixed(1)} |`);
  po = p; pc = q;
}
writeFileSync(`${outDir}/sections-${width}.md`, `# Section positions @${width}\n\n${secRows.join('\n')}\n`);
console.log(secRows.join('\n'));
const major = ['1.adBand', '2.header', '3.nav', '4.section', '5.promo', '6.section', '7.section', '8.section', '9.bar', '10.row', '12.section', '13.section', '14.footer', '__page'];
console.log('section positions (orig → clone):');
for (const m of major) { const p = o[m]?.[0]; const q = c[m]?.[0]; if (p && q) console.log(m.padEnd(12), `y ${p.y} → ${q.y} (${(q.y - p.y).toFixed(0)})`.padEnd(28), `h ${p.h} → ${q.h} (${(q.h - p.h).toFixed(0)})`); }
console.log(`${flags.length} landmark deltas > 2px (see ${outDir}/probe-${width}.md)`);
