// Ad-hoc QA capture: node tests/admin/shot.mjs <baseUrl> <outDir> <width> path...
import { chromium } from '@playwright/test';
const [base, out, width, ...paths] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(width), height: 900 } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base);
await page.fill('#admin-key', process.env.KEY1);
await page.click('button[type=submit]');
await page.waitForSelector('text=Confirm Super Admin access');
await page.fill('#admin-key', process.env.KEY2);
await page.click('button[type=submit]');
await page.waitForURL(/dashboard/);
for (const p of paths) {
  await page.goto(base + p);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(900);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const name = (p.replace(/[/?=&]+/g, '_') || 'root') + `-${width}.png`;
  await page.screenshot({ path: `${out}/${name}`, fullPage: true });
  console.log(p, 'overflow', overflow);
}
console.log('errors', JSON.stringify(errors.slice(0, 10)));
await browser.close();
