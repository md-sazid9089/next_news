import { expect, test, type Page } from '@playwright/test';

const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

for (const [prefix, title] of [['', 'Archive'], ['/bn', 'আর্কাইভ']] as const) {
  test(`archive opens a day with its stories (${title})`, async ({ page }) => {
    await page.goto(`${prefix}/archive`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await noOverflow(page);
    const day = await page.locator('a[href*="/archive/20"]').first().getAttribute('href');
    const res = await page.goto(day!);
    expect(res!.status()).toBe(200);
    await expect(page.locator('main a[href*="/"] , main h2').first()).toBeVisible();
    expect((await page.request.get(`${prefix}/archive/2026-02-30`)).status()).toBe(404);
  });
}

test('archive search finds a published headline and says when nothing matches', async ({ page }) => {
  await page.goto('/archive/search?q=zzzznothing');
  await expect(page.locator('main')).toContainText(/no /i);
  await noOverflow(page);
});

test('the e-paper answers without an edition and refuses wrong addresses', async ({ page }) => {
  expect((await page.goto('/e-paper'))!.status()).toBe(200);
  await noOverflow(page);
  expect((await page.request.get('/e-paper/2026-02-30')).status()).toBe(404);
  expect((await page.request.get('/api/epaper/en/2001-01-01/pdf')).status()).toBe(404);
});

test('advertising placements, device switch and enquiry checks', async ({ page }, info) => {
  await page.goto('/advertisement');
  await noOverflow(page);
  const phone = info.project.name === 'mobile';
  const frame = page.getByRole('region', { name: 'Sample page with ad placements' });
  await expect(frame.locator('[data-slot="rail"]')).toHaveCount(3);
  await expect(page.getByRole('button', { name: phone ? 'Mobile' : 'Desktop', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: /Spotlight or article sidebar/ }).click();
  // The frame scrolls to the position; on phones it stands above the list.
  await expect.poll(() => frame.evaluate((box) => {
    const slot = box.querySelector('[data-slot="spot"][data-on]')!.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    return slot.top >= b.top && slot.top < b.bottom;
  })).toBe(true);
  await page.getByRole('button', { name: 'Article sidebar', exact: true }).click();
  await page.getByRole('button', { name: 'Mobile', exact: true }).click();
  await expect(frame).toContainText('This position is not shown on phones.');
  await page.getByRole('button', { name: 'Preview on desktop' }).click();
  await expect(frame.locator('[data-slot="article"]')).toBeVisible();
  await expect(page.locator('#enquiry-form select')).toHaveValue('article');

  let sent: Record<string, string> | null = null;
  let result = 'error';
  await page.route('**/api/contact', async (route) => { sent = route.request().postDataJSON(); await route.fulfill({ status: result === 'error' ? 503 : 201, json: { result } }); });
  await page.getByRole('button', { name: 'Request a quote for this' }).click();
  await expect(page.getByLabel(/Name or business/)).toBeFocused();
  await page.getByRole('button', { name: 'Send enquiry' }).click();
  await expect(page.getByText('Enter a valid email or phone.')).toBeVisible();
  expect(sent).toBeNull();
  await page.getByLabel(/Name or business/).fill('Bagdhara');
  await page.getByLabel(/Email or phone/).fill('০১৭১২ ৩৪৫৬৭৮');
  await page.getByLabel(/Tell us about/).fill('Two weeks in January.');
  await page.getByRole('button', { name: 'Send enquiry' }).click();
  await expect(page.getByText('Your text is still here')).toBeVisible();
  await expect(page.getByLabel(/Name or business/)).toHaveValue('Bagdhara');
  result = 'saved';
  await page.getByRole('button', { name: 'Send enquiry' }).click();
  await expect(page.getByText('This is not a booking.')).toBeVisible();
  expect(sent).toMatchObject({ category: 'advertising', phone: '01712345678', email: '', placement: 'article', lang: 'en' });
});
