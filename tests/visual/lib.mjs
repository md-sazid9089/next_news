import { existsSync, readFileSync } from 'node:fs';

export const executablePath = existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined;
export const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
export const VIEWPORTS = [[1920, 1080], [1440, 900], [1280, 800], [1024, 768], [768, 1024], [430, 932], [390, 844], [360, 800]];
const landmarksScript = readFileSync(new URL('./landmarks.js', import.meta.url), 'utf8');

/** Opens a page, waits for fonts/images, scrolls to trigger lazy loading and freezes animations. */
export async function openPage(browser, url, width, height, isOrig) {
  const page = await browser.newPage({ viewport: { width, height }, userAgent: UA });
  await page.goto(url, { waitUntil: isOrig ? 'domcontentloaded' : 'networkidle', timeout: 90_000 }).catch(() => {});
  await page.waitForTimeout(isOrig ? 4000 : 1500);
  for (let y = 0; y < 30_000; y += 700) { await page.evaluate((t) => scrollTo(0, t), y); await page.waitForTimeout(60); }
  await page.evaluate(() => scrollTo(0, 0));
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}' });
  await page.waitForTimeout(600);
  return page;
}

export async function measureLandmarks(page, isOrig) {
  await page.addScriptTag({ content: landmarksScript });
  return page.evaluate((orig) => {
    const out = {};
    for (const [name, def] of Object.entries(window.__landmarks)) {
      let els = [];
      try { els = (orig ? def.o() : def.c()).filter(Boolean); } catch { els = []; }
      out[name] = els.map((e) => {
        const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
        return { x: +r.x.toFixed(1), y: +(r.y + scrollY).toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), fs: s.fontSize, lh: s.lineHeight, ls: s.letterSpacing, fw: s.fontWeight, color: s.color };
      });
    }
    out.__page = [{ x: 0, y: 0, w: document.documentElement.clientWidth, h: document.documentElement.scrollHeight }];
    return out;
  }, isOrig);
}

/** Headline line counts per list (height / line-height) with the rendered width. */
export async function measureTitles(page, isOrig) {
  return page.evaluate((orig) => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const S = orig ? {
      top: '.news-section-layout-40 .grid > section:nth-child(1) .card-title',
      lead: '.news-section-layout-40 .grid > section:nth-child(2) > .card .card-title',
      support: '.news-section-layout-40 .grid > section:nth-child(3) .card-title',
      spot: '.news-section-layout-1 .card-title',
      cat: '.news-section-layout-35 .card-title',
      feat: '.news-section-layout-3 .card-title',
      pick: '.most-popular-layout-2 .tabs-panel.is-active .card-title',
      mm: '.most-popular-layout-2 .bg-gray_1 .card-title',
      icymi: '.news-section-layout-15 .card-title',
    } : {
      top: '[class*="MainNewsGrid-module"][class*="__topNews"]:not([class*="Label"]):not([class*="Item"]):not([class*="List"]) .headline',
      lead: '[class*="MainNewsGrid-module"][class*="__leadCol"] > article .headline',
      support: '[class*="MainNewsGrid-module"][class*="__supportCol"] .headline',
      spot: '[class*="Spotlight-module"][class*="__section"] .headline',
      cat: '[class*="CategoryColumns-module"][class*="__section"] .headline',
      feat: '[class*="FeatureSection-module"][class*="__section"] .headline',
      pick: '[class*="EditorsPick-module"][class*="__list"] .headline',
      mm: '[class*="MultimediaSection-module"][class*="__panel"] .headline',
      icymi: '[class*="MissedNews-module"][class*="__section"] .headline',
    };
    const out = {};
    for (const [k, s] of Object.entries(S)) {
      out[k] = [...document.querySelectorAll(s)].filter(vis).map((e) => {
        const cs = getComputedStyle(e);
        return { lines: Math.round(e.getBoundingClientRect().height / parseFloat(cs.lineHeight)), w: Math.round(e.getBoundingClientRect().width), fs: cs.fontSize, lh: cs.lineHeight, ls: cs.letterSpacing };
      });
    }
    // The reference carousel keeps looping clones in the DOM: only the first five unique slides matter.
    return out;
  }, isOrig);
}
