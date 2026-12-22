import { expect, test } from '@playwright/test';

for (const prefix of ['', '/bn']) {
  test('newsroom pages and form ' + (prefix || 'English'), async ({ page }) => {
    await page.goto(prefix + '/about-us');
    const main = page.getByRole('main');
    await expect(main.locator('h1')).toBeVisible();
    await expect(main.locator('a[href="' + prefix + '/business"]')).toBeVisible();
    await expect(main.locator('img[alt]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await main.locator('a[href="' + prefix + '/contact-us"]').click();
    await expect(page).toHaveURL(prefix + '/contact-us');
    await expect(main.locator('select[name=category] option')).toHaveCount(6);
    await expect(main.locator('form button[type=submit]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('local test outbox accepts one message and rejects duplicates, spam and invalid email', async ({ page, baseURL }) => {
  test.skip(process.env.E2E_ISOLATED !== '1' || test.info().project.name !== 'desktop', 'Isolated local server with EMAIL_TRANSPORT=test only; runs once');
  const subject = 'Local QA ' + Date.now();
  const values = { name: 'QA', subject, email: 'qa-' + Date.now() + '@example.test', message: 'Isolated test message', category: 'corrections' };
  await page.goto('/contact-us');
  for (const k of ['name','subject','email','message'] as const) await page.locator('main [name=' + k + ']').fill(values[k]);
  await page.locator('main select').selectOption(values.category);
  await page.locator('main form button[type=submit]').click();
  await expect(page.locator('main [role=status]')).toContainText('has been sent', { timeout: 30000 });
  const post = async (data: object) => (await page.request.post('/api/contact', { headers: { origin: baseURL! }, data })).status();
  expect(await post(values)).toBe(409);
  expect(await post({ ...values, email: 'invalid' })).toBe(400);
  expect(await post({ ...values, website: 'spam' })).toBe(400);
  expect(await post(values)).toBe(409);
  expect(await post(values)).toBe(409);
  expect(await post(values)).toBe(429);
});
