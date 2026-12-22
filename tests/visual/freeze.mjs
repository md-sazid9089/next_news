/**
 * Freezes a snapshot of the reference site: landmark geometry, headline line counts and screenshots for all
 * eight viewports captured in one session. Later comparisons use this snapshot (the live page changes).
 *   node tests/visual/freeze.mjs [widths...]
 * Output: research/measurements/v2/frozen/original-<w>.json (numbers only) and
 *         references/screenshots/original/frozen-<w>x<h>[-fold].png (third-party captures, git-ignored)
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { VIEWPORTS, executablePath, measureLandmarks, measureTitles, openPage } from './lib.mjs';

const only = process.argv.slice(2).map(Number);
mkdirSync('research/measurements/v2/frozen', { recursive: true });
mkdirSync('references/screenshots/original', { recursive: true });
const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--host-resolver-rules=MAP *.cloudinary.com ~NOTFOUND'] });
for (const [w, h] of VIEWPORTS) {
  if (only.length && !only.includes(w)) continue;
  const page = await openPage(browser, 'https://www.thedailystar.net/', w, h, true);
  const landmarks = await measureLandmarks(page, true);
  const titles = await measureTitles(page, true);
  await page.screenshot({ path: `references/screenshots/original/frozen-${w}x${h}.png`, fullPage: true });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: `references/screenshots/original/frozen-${w}x${h}-fold.png` });
  writeFileSync(`research/measurements/v2/frozen/original-${w}.json`, JSON.stringify({ capturedAt: new Date().toISOString(), viewport: [w, h], landmarks, titles }));
  console.log('frozen', w, 'page height', landmarks.__page[0].h);
  await page.close();
}
await browser.close();
