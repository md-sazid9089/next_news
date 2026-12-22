/**
 * Visual QA capture. Usage:
 *   node tests/visual/capture.mjs clone   [baseUrl]   -> references/screenshots/clone/
 *   node tests/visual/capture.mjs original            -> references/screenshots/original/ (git-ignored)
 * Uses the system Chromium when PLAYWRIGHT_CHROMIUM_PATH or /usr/bin/chromium exists.
 */
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';

const target = process.argv[2] ?? 'clone';
const base = target === 'original' ? 'https://www.thedailystar.net/' : process.argv[3] ?? 'http://localhost:3000/';
const outDir = `references/screenshots/${target}`;
mkdirSync(outDir, { recursive: true });

const viewports = [
  [1920, 1080], [1440, 900], [1280, 800], [1024, 768],
  [768, 1024], [430, 932], [390, 844], [360, 800],
];
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--host-resolver-rules=MAP *.cloudinary.com ~NOTFOUND'] });

for (const [width, height] of viewports) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(base, { waitUntil: 'networkidle', timeout: 90_000 }).catch(() => {});
  // Scroll through the page so lazy images load, then return to the top.
  for (let y = 0; y < 16_000; y += 700) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(80);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.screenshot({ path: `${outDir}/home-${width}x${height}.png`, fullPage: true });
  await page.screenshot({ path: `${outDir}/home-${width}x${height}-fold.png` });
  console.log(`${target} ${width}x${height} horizontal-overflow=${overflow}px`);
  await page.close();
}
await browser.close();
