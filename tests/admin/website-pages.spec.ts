import { expect, test } from '@playwright/test';
import { ADMIN, BASE, signIn, STAFF_MODE } from './auth';

test('website page editing and contact inbox are restricted to Super Admins', async ({ page, browser }, info) => {
  test.skip(info.project.name !== 'desktop' || !STAFF_MODE || (BASE !== 'http://localhost:3142' && !/^https:\/\/[\w-]+\.vercel\.app\/?$/.test(BASE)), 'Staff preview only');
  const requestInbox = async (p: typeof page) => p.request.post(ADMIN + '/api/content', {
    headers: { origin: new URL(BASE).origin }, data: { method: 'inbox', args: ['unread', 0] },
  });
  await signIn(page, 'editor');
  expect((await requestInbox(page)).status()).toBe(403);
  await page.goto(ADMIN + '/website-pages');
  await expect(page).toHaveURL(/dashboard/);
  const admin = await browser.newPage();
  await signIn(admin);
  expect((await requestInbox(admin)).status()).toBe(200);
  await admin.goto(ADMIN + '/website-pages');
  await expect(admin.getByLabel('Introduction', { exact: true })).toBeVisible();
  await admin.getByRole('button', { name: 'বাংলা', exact: true }).click();
  await expect(admin.getByLabel('Introduction', { exact: true })).toHaveAttribute('lang','bn');
  if (BASE === 'http://localhost:3142') {
    const change = async (status: string, id?: string) => {
      const res = await admin.request.post(ADMIN + '/api/content', {
        headers: { origin: BASE }, data: { method: 'inbox', args: [status, 0, id] },
      });
      expect(res.status()).toBe(200);
      return (await res.json()).result as {id: string}[];
    };
    const id = (await change('unread'))[0]!.id;
    for (const status of ['read','archived','unread']) {
      await change(status, id);
      expect((await change(status)).some(row => row.id === id)).toBe(true);
    }
    const copy = admin.getByLabel('Introduction', { exact: true });
    const original = await copy.inputValue();
    await copy.fill(original + ' QA');
    await admin.getByRole('button', { name: 'Save pages' }).click();
    await expect(admin.getByText('Website pages saved.')).toBeVisible();
    await admin.reload();
    await expect(copy).toBeVisible();
    await admin.getByRole('button', { name: 'বাংলা', exact: true }).click();
    await expect(copy).toHaveValue(original + ' QA');
    await copy.fill(original);
    await admin.getByRole('button', { name: 'Save pages' }).click();
    await expect(admin.getByText('Website pages saved.')).toBeVisible();
  }
  await admin.close();
});
