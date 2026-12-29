import { expect, test, type Page } from '@playwright/test';

/** Uploaded photos do not load during tests: `playwright.config.ts` blocks Cloudinary. */
const CLOUD = /cloudinary\.com|\/img\/cl-/;

const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) > 1024;
const switchLink = (page: Page) => page.getByTestId('language-switch').locator('visible=true').first();


test.describe('English–Bangla language toggle', () => {
  test.beforeEach(async ({ context }) => {
    await context.clearCookies();
  });

  test('English is the default and the toggle reads বাংলা', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(switchLink(page)).toHaveText('বাংলা');
    await expect(page.getByRole('heading', { name: 'Top News', exact: true })).toBeVisible();
  });

  test('switching translates the whole homepage and back again', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !CLOUD.test(m.location().url) && errors.push(m.text()));
    await page.goto('/');
    await switchLink(page).click();
    await expect(page).toHaveURL(/\/bn$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
    await expect(switchLink(page)).toHaveText('English');
    for (const name of ['শীর্ষ সংবাদ', 'স্পটলাইট', 'মতামত', 'বাণিজ্য', 'খেলাধুলা', 'ফিচার', 'আপনার এলাকার সংবাদ', 'যদি মিস করে থাকেন', 'ছবিতে']) {
      await expect(page.getByRole('heading', { name, exact: true }).first()).toBeVisible();
    }
    if (isDesktop(page)) {
      const nav = page.getByRole('navigation', { name: 'প্রধান' });
      for (const label of ['সংবাদ', 'মতামত', 'বাণিজ্য', 'খেলাধুলা']) await expect(nav.getByRole('link', { name: label, exact: true })).toBeVisible();
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await switchLink(page).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { name: 'Top News', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('preference persists across navigation, refresh and new visits', async ({ page }) => {
    await page.goto('/news');
    await switchLink(page).click();
    await expect(page).toHaveURL(/\/bn\/news$/);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
    const cookies = await page.context().cookies();
    expect(cookies.find((c) => c.name === 'tnn_locale')?.value).toBe('bn');
    await page.goto('/business');
    await expect(page).toHaveURL(/\/bn\/business$/);
    await switchLink(page).click();
    await expect(page).toHaveURL(/\/business$/);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('article, category and search query are preserved', async ({ page }) => {
    await page.goto('/business');
    const href = await page.locator('main h2 a[href^="/business/"], main h3 a[href^="/business/"]').first().getAttribute('href');
    await page.goto(href!);
    const englishTitle = await page.locator('h1').first().innerText();
    await switchLink(page).click();
    await expect(page).toHaveURL(new RegExp(`/bn${href}$`));
    const banglaTitle = await page.locator('h1').first().innerText();
    expect(banglaTitle).not.toBe(englishTitle);
    expect(banglaTitle).toMatch(/[\u0980-\u09FF]/);
    await expect(page.locator('article p').first()).toContainText(/[\u0980-\u09FF]/);

    await page.goto('/bn/search?q=%E0%A6%87%E0%A6%B2%E0%A6%BF%E0%A6%B6');
    await expect(page.locator('h1')).toContainText('ইলিশ');
    await switchLink(page).click();
    await expect(page).toHaveURL(/\/search\?q=%E0%A6%87%E0%A6%B2%E0%A6%BF%E0%A6%B6$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('back and forward return to the previous language', async ({ page }) => {
    await page.goto('/opinion');
    await switchLink(page).click();
    await expect(page).toHaveURL(/\/bn\/opinion$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/opinion$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.goForward();
    await expect(page).toHaveURL(/\/bn\/opinion$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
  });

  test('regional search and dates are localized in Bangla', async ({ page }) => {
    await page.goto('/bn');
    await page.getByLabel('বিভাগ', { exact: true }).selectOption('Sylhet');
    await page.getByLabel('জেলা', { exact: true }).selectOption('Sunamganj');
    await page.getByRole('button', { name: 'খুঁজুন', exact: true }).click();
    await expect(page).toHaveURL(/\/bn\/search\?division=Sylhet&district=Sunamganj/);
    await expect(page.locator('h1')).toContainText('সুনামগঞ্জ');
    await page.goto('/bn/todays-news');
    await expect(page.locator('main')).toContainText('ডিসেম্বর ২০২৬');
  });

  test('Bangla pages declare hreflang alternates and Bengali fonts', async ({ page }) => {
    await page.goto('/bn/news');
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute('href', /\/news$/);
    await expect(page.locator('link[rel="alternate"][hreflang="bn"]')).toHaveAttribute('href', /\/bn\/news$/);
    const font = await page.locator('h1').first().evaluate((e) => getComputedStyle(e).fontFamily);
    expect(font).toMatch(/Bengali/i);
  });
});

test.describe('Social link previews', () => {
  const crawler = { 'user-agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)' };

  test('English and Bangla articles expose server-rendered share metadata with a reachable image', async ({ request }) => {
    const sitemap = await (await request.get('/sitemap.xml')).text();
    // The latest article may be published in only one language.
    const paths = new Set([...sitemap.matchAll(/<loc>https?:\/\/[^/<]+(\/[^<]+\/news\/[^<]+)<\/loc>/g)].map((m) => m[1]!));
    const article = [...paths].find((p) => !p.startsWith('/bn/') && paths.has('/bn' + p));
    expect(article).toBeTruthy();
    for (const path of [article!, `/bn${article}`]) {
      const res = await request.get(path, { headers: crawler, maxRedirects: 0 });
      expect(res.status()).toBe(200);
      const html = await res.text();
      const meta = (p: string) => html.match(new RegExp(`<meta (?:property|name)="${p}" content="([^"]*)"`))?.[1];
      expect(meta('og:type')).toBe('article');
      expect(meta('og:url')?.endsWith(path)).toBe(true);
      expect(meta('og:title')).toContain('The Next News');
      expect(meta('og:description')).toBeTruthy();
      expect(meta('og:site_name')).toBe('The Next News');
      expect(meta('og:locale')).toBe(path.startsWith('/bn/') ? 'bn_BD' : 'en_US');
      expect(meta('article:published_time')).toBeTruthy();
      expect(meta('twitter:card')).toBe('summary_large_image');
      const image = meta('og:image')!;
      expect(image).toMatch(/^https:\/\//);
      const imagePath = new URL(image).pathname;
      const type = meta('og:image:type');
      // The Cloudinary OG transform forces JPEG. Bundled photos keep their original format.
      if (imagePath.startsWith('/img/')) {
        expect(imagePath).toMatch(/\/og$/);
        expect(type).toBe('image/jpeg');
      } else {
        expect(type).toMatch(/^image\/(jpeg|png|webp|gif)$/);
      }
      const img = await request.get(imagePath, { headers: crawler });
      expect(img.status()).toBe(200);
      expect(img.headers()['content-type']?.split(';')[0]).toBe(type);
    }
  });

  test('the homepage shares the branded fallback image with its canonical URL', async ({ request }) => {
    for (const path of ['/', '/bn']) {
      const html = await (await request.get(path, { headers: crawler })).text();
      const url = html.match(/<meta property="og:url" content="([^"]*)"/)?.[1] ?? '';
      expect(path === '/' ? /^https?:\/\/[^/]+\/?$/.test(url) : url.endsWith('/bn')).toBe(true);
      expect(html).toContain('<meta property="og:image:width" content="1200"/>');
      expect(html).toContain('<meta property="og:image:height" content="630"/>');
    }
  });

  test('a server that is not the public site keeps every crawler out', async ({ request }) => {
    const robots = await (await request.get('/robots.txt')).text();
    expect(robots).toMatch(/^User-Agent: \*\nDisallow: \/\s*$/i);
    expect(await (await request.get('/news', { headers: crawler })).text()).toContain('<meta name="robots" content="noindex, nofollow"/>');
  });
});
