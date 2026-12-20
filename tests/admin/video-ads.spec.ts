import { expect, test } from '@playwright/test';
import { ADMIN, BASE, STAFF_MODE, signIn } from './auth';

test('YouTube campaign validation, placement, playback and fallback in both editions', async ({ page, browser }, info) => {
  test.skip(info.project.name !== 'desktop' || !STAFF_MODE || !/^https:\/\/[\w-]+\.vercel\.app\/?$/.test(BASE), 'Only on staff previews');
  test.setTimeout(120_000);
  await signIn(page);
  const call = async (method: string, arg: unknown) => page.request.post(ADMIN + '/api/content', {
    headers: { origin: new URL(BASE).origin }, data: { method, args: [arg] },
  });
  const stamp = Date.now();
  const campaign = {
    id: 'cmp-test-' + stamp, name: 'QA video ' + stamp, advertiser: 'QA Brand', advertiserBn: 'পরীক্ষা',
    creativeSrc: '', placementId: 'spotlight-video', youtubeUrl: 'https://youtu.be/M7lc1UVf-VE',
    cta: 'Explore', ctaBn: 'দেখুন', href: 'https://example.org/', sponsored: false, paused: false,
    startsAt: new Date(stamp - 60000).toISOString(), endsAt: new Date(stamp + 600000).toISOString(),
  };
  const premium = { ...campaign, id: campaign.id + '-p', placementId: 'after-spotlight-video' };
  await page.route('https://www.youtube.com/embed/**', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
  await page.goto(ADMIN + '/advertisements');
  await page.getByRole('button', { name: 'New campaign' }).click();
  const form = page.getByRole('dialog');
  await expect(form.getByTestId('creative-upload')).toHaveCount(1);
  await form.getByLabel(/^Placement/).selectOption(campaign.placementId);
  await expect(form.getByTestId('creative-upload')).toHaveCount(0);
  await form.getByLabel(/^YouTube URL/).fill(campaign.youtubeUrl);
  await expect(form.locator('iframe')).toHaveAttribute('src', 'https://www.youtube.com/embed/M7lc1UVf-VE');
  await expect(form.locator('[data-campaign]')).toHaveCount(0);
  const reader = await browser.newPage();
  // Deterministic IFrame API callbacks without ad traffic or depending on YouTube availability in CI.
  await reader.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `window.YT = { Player: class {
      constructor(el, opts) {
        this.events = opts.events;
        this.frame = document.createElement('iframe');
        el.replaceWith(this.frame);
        this.frame.addEventListener('simulate-error', () => this.events.onError({ data: 101 }));
        setTimeout(() => this.events.onReady(), 0);
      }
      getIframe() { return this.frame; }
      mute() { this.frame.dataset.muted = 'yes'; }
      playVideo() { this.frame.dataset.state = 'playing'; this.events.onStateChange({ data: 1 }); }
      pauseVideo() { this.frame.dataset.state = 'paused'; this.events.onStateChange({ data: 2 }); }
      destroy() { this.frame.remove(); }
    }};
    window.onYouTubeIframeAPIReady();`,
  }));
  try {
    expect((await call('saveCampaign', { ...campaign, youtubeUrl: 'https://youtube.com.example.org/watch?v=M7lc1UVf-VE' })).status()).toBe(400);
    for (const c of [campaign, premium]) expect((await call('saveCampaign', c)).status()).toBe(200);
    const standard = reader.locator('[data-campaign="' + campaign.id + '"]');
    const strip = reader.locator('[data-campaign="' + premium.id + '"]');
    for (const bn of [false, true]) {
      await reader.setViewportSize(bn ? { width: 390, height: 844 } : { width: 1440, height: 900 });
      await expect.poll(async () => {
        await reader.goto(bn ? '/bn' : '/', { waitUntil: 'domcontentloaded' });
        return (await standard.count()) + (await strip.count());
      }, { timeout: 20000 }).toBe(2);
      await expect(standard).toContainText(bn ? 'পরীক্ষা' : 'QA Brand');
      await expect(strip.getByRole('link', { name: bn ? 'দেখুন' : 'Explore' })).toHaveAttribute('href', campaign.href);
      await standard.scrollIntoViewIfNeeded();
      const player = standard.locator('iframe');
      await expect(player).toHaveAttribute('data-muted', 'yes');
      await expect(player).toHaveAttribute('data-state', 'playing');
      await reader.evaluate(() => window.scrollTo(0, 0));
      await expect(player).toHaveAttribute('data-state', 'paused');
      await strip.scrollIntoViewIfNeeded();
      await strip.locator('iframe').dispatchEvent('simulate-error');
      await expect(strip.getByRole('status')).toBeVisible();
      await expect(strip.getByRole('link')).toBeVisible();
      expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  } finally {
    await reader.close();
    for (const c of [campaign, premium]) await call('deleteCampaign', c.id);
  }
});
