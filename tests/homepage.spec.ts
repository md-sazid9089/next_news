import { expect, test, type Page } from '@playwright/test';

/** Uploaded photos do not load during tests: `playwright.config.ts` blocks Cloudinary. */
const CLOUD = /cloudinary\.com|\/img\/cl-/;

const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) > 1024;

test.describe('homepage', () => {
  test('renders every section in reference order without console errors or overflow', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && !CLOUD.test(m.location().url) && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    const order = ['Top News', 'Spotlight', 'Opinion', 'Business', 'Sports', 'Entertainment', 'Feature', 'News From Your Area', 'In Case You Missed It', 'In Pictures'];
    // Reading order: a later section is lower, or on the same row and further right.
    let last = { x: -1, y: -1 };
    for (const name of order) {
      const heading = page.getByRole('heading', { name, exact: true }).first();
      await expect(heading).toBeVisible();
      const box = (await heading.boundingBox())!;
      const follows = box.y > last.y + 2 || (Math.abs(box.y - last.y) <= 2 && box.x > last.x);
      expect(follows, `${name} should follow the previous section`).toBe(true);
      last = { x: box.x, y: box.y };
    }
    await expect(page.getByRole('tab', { name: "Editor's Pick" })).toBeVisible();
    await expect(page.getByRole('contentinfo')).toContainText('© 2026 The Next News. All rights reserved.');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // Every image on the page decodes.
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } });
    const broken = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.currentSrc || i.src));
    expect(broken.filter((src) => !CLOUD.test(src))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('lead carousel steps one slide at a time and wraps (reference behaviour)', async ({ page }) => {
    await page.goto('/');
    const carousel = page.locator('[aria-label="More top stories"]');
    const dots = carousel.getByRole('button', { name: /Go to news slide/ });
    await expect(dots).toHaveCount(5);
    await expect(dots.nth(0)).toHaveAttribute('aria-current', 'true');

    const track = carousel.locator('[data-track]');
    const measure = () => track.evaluate((e) => ({
      x: new DOMMatrix(getComputedStyle(e).transform).m41,
      step: e.getBoundingClientRect().width / Number(getComputedStyle(e).getPropertyValue('--count')),
    }));
    const before = await measure();
    await carousel.getByRole('button', { name: 'Next news' }).click();
    await page.waitForTimeout(450);
    const after = await measure();
    expect(Math.abs(Math.abs(after.x - before.x) - after.step)).toBeLessThan(2);
    await expect(dots.nth(1)).toHaveAttribute('aria-current', 'true');

    await dots.nth(4).click();
    await expect(dots.nth(4)).toHaveAttribute('aria-current', 'true');
    await carousel.getByRole('button', { name: 'Next news' }).click();
    await expect(dots.nth(0)).toHaveAttribute('aria-current', 'true');
    await carousel.getByRole('button', { name: 'Previous news' }).click();
    await expect(dots.nth(4)).toHaveAttribute('aria-current', 'true');
  });

  test("Editor's Pick and Slow Reads tabs switch panels (mouse and keyboard)", async ({ page }) => {
    await page.goto('/');
    const pick = page.getByRole('tab', { name: "Editor's Pick" });
    const slow = page.getByRole('tab', { name: 'Slow Reads' });
    await expect(pick).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel').filter({ hasText: 'Rohingya' })).toBeVisible();
    await slow.click();
    await expect(slow).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel').filter({ hasText: 'ferry captains' })).toBeVisible();
    await slow.press('ArrowLeft');
    await expect(pick).toHaveAttribute('aria-selected', 'true');
    await expect(pick).toBeFocused();
  });

  test('regional search filters by dependent division and district', async ({ page }) => {
    await page.goto('/');
    const division = page.getByLabel('Division');
    const district = page.getByLabel('District');
    const submit = page.getByRole('button', { name: 'Search', exact: true });
    await expect(district).toBeDisabled();
    await expect(submit).toBeDisabled();
    await division.selectOption('Barishal');
    await expect(district.locator('option')).toHaveCount(7);
    await district.selectOption('Bhola');
    await submit.click();
    await expect(page).toHaveURL(/\/search\?division=Barishal&district=Bhola/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('News from Bhola, Barishal');
    await expect(page.getByText('Bhola fishermen return')).toBeVisible();
  });
});

test.describe('header', () => {
  test('category dropdown opens on hover (desktop)', async ({ page }) => {
    test.skip(!isDesktop(page), 'desktop only');
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main' }).first();
    await nav.getByRole('link', { name: 'Business' }).hover();
    const sub = nav.getByRole('link', { name: 'Startups' });
    await expect(sub).toBeVisible();
    await sub.click();
    await expect(page).toHaveURL(/\/business\/startups$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Startups');
  });

  test('hamburger menu opens, navigates and closes with Escape', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Open menu' }).first().click();
    const menu = page.getByRole('dialog', { name: 'Site menu' });
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await page.getByRole('button', { name: 'Open menu' }).first().click();
    if (!isDesktop(page)) {
      await menu.getByRole('button', { name: 'Expand Culture' }).click();
      await expect(menu.getByRole('link', { name: 'Music' })).toBeVisible();
      await menu.getByRole('link', { name: 'Music' }).click();
    } else {
      await menu.getByRole('link', { name: 'Music' }).click();
    }
    await expect(page).toHaveURL(/\/culture\/music$/);
    await expect(menu).toBeHidden();
  });

  test('search panel opens, closes and returns local results', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Open search' }).first().click();
    const panel = page.getByRole('search', { name: 'Search' });
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await page.getByRole('button', { name: 'Open search' }).first().click();
    await panel.getByRole('searchbox').fill('cricket');
    await panel.getByRole('searchbox').press('Enter');
    await expect(page).toHaveURL(/\/search\?q=cricket/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('cricket');
    await expect(page.getByText('stories found')).toBeVisible();
  });
});

test.describe('templates', () => {
  const routes = ['/news', '/opinion', '/business', '/sports', '/lifestyle', '/culture', '/slow-reads', '/youth', '/tnn-plus', '/next-multimedia', '/todays-news', '/top-news-center', '/about-us', '/photo', '/author/rafiq-uddin', '/e-paper', '/bangla'];
  for (const route of routes) {
    test(`route ${route} renders`, async ({ page }) => {
      const res = await page.goto(route);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    });
  }

  test('unknown routes return 404', async ({ page }) => {
    const res = await page.goto('/no-such-section');
    expect(res?.status()).toBe(404);
  });

  test('article navigation, back button and video preview', async ({ page }) => {
    await page.goto('/');
    // The preview newsroom can replace any of the seeded headlines.
    const story = page.locator('main .headline a[href*="/news/"]:visible').first();
    const headline = (await story.textContent())?.trim();
    expect(headline).toBeTruthy();
    const destination = await story.getAttribute('href');
    await story.click();
    await expect(page).toHaveURL(destination!);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(headline!);
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/next-multimedia');
    await page.getByRole('link', { name: /Inside the control room/ }).first().click();
    await page.getByRole('button', { name: 'Play video preview' }).click();
    await expect(page.getByText('Preview playback')).toBeVisible();
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  });

  test('gallery navigation with buttons and keyboard', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: /Today's Gallery \(2026\.12\.04\)/ }).click();
    await expect(page.getByText('1 / 6')).toBeVisible();
    await page.getByRole('button', { name: 'Next photo' }).click();
    await expect(page.getByText('2 / 6')).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByText('1 / 6')).toBeVisible();
    await page.getByRole('button', { name: 'Show photo 4' }).click();
    await expect(page.getByText('4 / 6')).toBeVisible();
  });

  test('legacy brand routes redirect to the renamed sections', async ({ page }) => {
    await page.goto('/ds-plus');
    await expect(page).toHaveURL(/\/tnn-plus/);
    await page.goto('/ds-multimedia');
    await expect(page).toHaveURL(/\/next-multimedia/);
  });
});

test.describe('branding', () => {
  test('uses The Next News in title, masthead, metadata and footer', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/The Next News/);
    await expect(page.locator('a[aria-label="Home — The Next News"]:visible').first()).toBeVisible();
    await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute('href', /\/branding\/favicon\.ico/);
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content', 'The Next News');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#172F4E');
    await expect(page.getByRole('contentinfo')).toContainText('© 2026 The Next News');
    await expect(page.getByRole('contentinfo')).toContainText('digital news platform');
  });

  test('exposes TNN+ and Next Multimedia navigation and section branding', async ({ page }) => {
    await page.goto('/');
    if (isDesktop(page)) {
      await expect(page.locator('a[href="/tnn-plus"]:visible').first()).toBeVisible();
    } else {
      await page.getByRole('button', { name: 'Open menu' }).first().click();
      await expect(page.getByRole('dialog', { name: 'Site menu' }).getByRole('link', { name: 'TNN+' })).toBeVisible();
    }
    await expect(page.locator('section[aria-label="Next Multimedia"]')).toBeVisible();
    await page.goto('/tnn-plus');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('TNN+');
    await page.goto('/next-multimedia');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Next Multimedia');
  });

  test('public pages do not show unintended previous-brand labels', async ({ page }) => {
    for (const route of ['/', '/tnn-plus', '/next-multimedia', '/todays-news', '/top-news-center', '/photo', '/search?q=news']) {
      await page.goto(route);
      const text = await page.locator('body').innerText();
      expect(text, route).not.toMatch(/Daily Star|DailyStar|daily-star|thedailystar|DS\+|Star Multimedia/);
    }
  });
});
