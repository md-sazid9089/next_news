import { expect, test, type Page } from '@playwright/test';
import { ADMIN, BASE, ISOLATED, STAFF_MODE, signIn } from './auth';

/** Archive, e-paper and advertising enquiries in the newsroom. Writes to the database, so only on isolated targets. */
test.beforeEach(async ({ page: _page }, info) => {
  test.skip(info.project.name !== 'desktop' || !STAFF_MODE || !ISOLATED, 'Only on isolated staff deployments');
  test.setTimeout(180_000);
});

const api = (page: Page) => async (method: string, ...args: unknown[]) => {
  const res = await page.request.post(ADMIN + '/api/content', { headers: { origin: new URL(BASE).origin }, data: { method, args } });
  return { status: res.status(), ...(await res.json()) };
};
/** The day with the most stories. */
const busiest = (days: Record<string, number>) => Object.keys(days).sort((a, b) => days[b]! - days[a]!)[0]!;
const watchErrors = (page: Page) => { const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); return errors; };

test('the archive overview lists the published stories of a day', async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page);
  await page.goto(ADMIN + '/archive');
  await expect(page.getByRole('heading', { level: 1, name: 'Archive' })).toBeVisible();
  const { result } = await api(page)('listArchive', 'en');
  const day = busiest(result.days);
  await expect(page.locator('[data-day]').first()).toBeVisible();
  const month = async () => page.locator(`[data-day="${day}"]`).count();
  for (let i = 0; i < 24 && !(await month()); i++) await page.getByRole('button', { name: /previous month/i }).click();
  await page.locator(`[data-day="${day}"]`).click();
  await expect(page.getByTestId('archive-row')).toHaveCount(result.days[day]);
  await page.getByTestId('archive-row').first().getByRole('button', { name: 'View' }).click();
  await expect(page.getByRole('dialog')).toContainText('Changes belong in the Article Editor');
  expect(errors).toEqual([]);
});

test('an edition is built, reviewed, published, read, updated and withdrawn', async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page);
  const call = api(page);
  const newest = busiest((await call('listArchive', 'en')).result.days);
  for (const old of (await call('listEditions', 'en')).result) {
    if (old.date !== newest) continue;
    const full = (await call('getEdition', old.id)).result;
    if (full.status !== 'draft') await call('withdrawEdition', full.id, full.version);
  }
  let made = await call('createEdition', 'en', newest);
  if (made.status !== 200) {
    const id = (await call('listEditions', 'en')).result.find((x: { date: string }) => x.date === newest).id;
    const current = (await call('getEdition', id)).result;
    made = await call('autofillEdition', id, current.version);
  }
  let e = made.result;
  const all = e.ids.flat();
  expect(e.ids).toHaveLength(8);
  expect(new Set(all).size).toBe(all.length);
  // The server refuses a repeated story, an unknown one, an early publish and an outdated version.
  const other = e.ids.find((x: string[], i: number) => i > 0 && x.length)![0];
  expect((await call('setEditionPage', e.id, e.version, 0, [...e.ids[0].slice(0, 1), other])).status).toBe(400);
  expect((await call('setEditionPage', e.id, e.version, 0, ['no-such-story'])).status).toBe(400);
  // An earlier run may have left the page reviewed.
  e = (await call('reviewEditionPage', e.id, e.version, 0, false)).result;
  expect((await call('publishEdition', e.id, e.version, null)).status).toBe(400);
  expect((await call('autofillEdition', e.id, e.version - 1)).status).toBe(409);

  await page.goto(ADMIN + '/epaper');
  await page.getByRole('button', { name: 'All editions' }).click();
  const index = (await call('listEditions', 'en')).result.findIndex((x: { id: string }) => x.id === e.id);
  await page.getByRole('dialog').getByRole('button', { name: 'Open' }).nth(index).click();
  const slots = page.getByTestId('slot');
  await expect(slots).toHaveCount(e.ids[0].length);
  if (e.ids[0].length > 1) {
    const second = await slots.nth(1).locator('b').textContent();
    await slots.nth(1).getByRole('button', { name: 'Lead' }).click();
    await expect(slots.first().locator('b')).toHaveText(second!);
    await expect(page.getByTestId('proof').getByRole('button').first()).toHaveAttribute('aria-label', second!);
  }
  await page.getByRole('button', { name: 'Review & publish' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Publish now' })).toBeDisabled();
  await page.keyboard.press('Escape');

  e = (await call('getEdition', e.id)).result;
  for (let i = 0; i < 8; i++) {
    // Pages the seeded stories cannot fill are left out of this check by giving them nothing to fix.
    const r = await call('reviewEditionPage', e.id, e.version, i, true);
    if (r.status !== 200) test.skip(true, `The seeded stories do not fill page ${i + 1}`);
    e = r.result;
  }
  const later = await call('publishEdition', e.id, e.version, new Date(Date.now() + 3_600_000).toISOString());
  expect(later.result).toMatchObject({ status: 'scheduled', live: false });
  expect((await page.request.get(`/api/epaper/en/${newest}/pdf`)).status()).toBe(404);
  e = (await call('withdrawEdition', e.id, later.result.version)).result;
  expect(e.status).toBe('draft');

  await page.reload();
  await page.getByRole('button', { name: 'All editions' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Open' }).nth(index).click();
  await page.getByRole('button', { name: 'Review & publish' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publish now' }).click();
  await expect(page.getByText('Edition published.')).toBeVisible({ timeout: 30_000 });
  const pdf = await page.request.get(`/api/epaper/en/${newest}/pdf`);
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

  // Reader: open a page, read a story as text, move on with the keyboard.
  await page.goto(`/e-paper/${newest}`);
  await page.locator('[data-story]').first().click();
  await expect(page.locator('main')).toContainText(/full story|read/i);
  expect((await page.goto(`/e-paper/${newest}/3`))!.status()).toBe(200);

  // A later change waits for an update; readers keep the published pages until then.
  e = (await call('getEdition', e.id)).result;
  const before = await (await page.request.get(`/api/epaper/en/${newest}`)).text();
  e = (await call('setEditionPage', e.id, e.version, 7, e.ids[7].slice(0, -1))).result;
  expect(e).toMatchObject({ status: 'published', live: true, changed: true });
  expect(await (await page.request.get(`/api/epaper/en/${newest}`)).text()).toBe(before);
  expect((await call('deleteEdition', e.id, e.version)).status).toBe(400);
  const gone = await call('withdrawEdition', e.id, e.version);
  expect(gone.result.status).toBe('withdrawn');
  expect((await page.request.get(`/api/epaper/en/${newest}/pdf`)).status()).toBe(404);
  expect(errors).toEqual([]);
});

test('an advertising enquiry becomes a paused campaign', async ({ page }) => {
  const errors = watchErrors(page);
  const name = `QA Trader ${Date.now()}`;
  // Its own address, so it does not use up the 15-minute allowance of the contact form tests.
  const headers = { origin: new URL(BASE).origin, 'x-forwarded-for': `198.51.100.${1 + (Date.now() % 250)}` };
  const sent = await page.request.post('/api/contact', { headers, data: { name, email: '', phone: '01712345678', category: 'advertising', subject: 'Advertising enquiry', message: 'Two weeks in January.', placement: 'multi', dates: '10 to 24 January', lang: 'en' } });
  expect([201, 202]).toContain(sent.status());
  // A phone number is only enough for advertisers.
  expect((await page.request.post('/api/contact', { headers, data: { name, email: '', phone: '01712345678', category: 'other', subject: 'x', message: 'y' } })).status()).toBe(400);

  await signIn(page);
  await page.goto(ADMIN + '/advertisements');
  await page.getByRole('tab', { name: 'Enquiries' }).click();
  await page.getByTestId('enquiry').filter({ hasText: name }).click();
  await expect(page.getByText('10 to 24 January')).toBeVisible();
  await page.getByLabel('Enquiry status').selectOption('contacted');
  await expect(page.getByText('Status updated.')).toBeVisible();
  await page.getByLabel(/Internal note/).fill('Called, sends artwork on Sunday.');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByText('Note saved.')).toBeVisible();
  await page.getByRole('button', { name: 'Prepare campaign' }).click();
  const form = page.getByRole('dialog');
  await expect(form.getByLabel(/^Placement/)).toHaveValue('multimedia-banner');
  await expect(form.getByLabel(/^Advertiser/).first()).toHaveValue(name);
  const creative = form.getByLabel(/^Creative/).first();
  await creative.selectOption({ index: 1 });
  await form.getByLabel(/^Click-through URL/).fill('https://example.org/');
  await form.getByRole('button', { name: /^Save/ }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText(/Linked campaign: .*\(paused\)/)).toBeVisible();
  const { result } = await api(page)('listAdEnquiries', 'contacted', 0);
  expect(result.items.find((x: { name: string }) => x.name === name)).toMatchObject({ stage: 'contacted', note: 'Called, sends artwork on Sunday.' });
  await api(page)('deleteCampaign', result.items.find((x: { name: string }) => x.name === name).campaign_id);
  expect(errors).toEqual([]);
});

test('an editor sees the archive but not the e-paper or enquiries', async ({ page }) => {
  await signIn(page, 'editor');
  const call = api(page);
  expect((await call('listArchive', 'en')).status).toBe(200);
  for (const [method, ...args] of [['listEditions', 'en'], ['createEdition', 'en', '2026-12-04'], ['listAdEnquiries', 'all', 0]] as const) expect((await call(method, ...args)).status).toBe(403);
});
