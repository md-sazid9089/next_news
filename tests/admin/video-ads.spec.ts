import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ADMIN, BASE, ISOLATED, STAFF_MODE, signIn } from './auth';

test('YouTube campaign validation, placement, playback and fallback in both editions', async ({ page, browser }, info) => {
  test.skip(info.project.name !== 'desktop' || !STAFF_MODE || !ISOLATED, 'Only on isolated staff deployments');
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
  await expect(form.getByLabel(/^Fallback image/)).toHaveValue('');
  await form.getByLabel(/^Video URL/).fill(campaign.youtubeUrl);
  await expect(form.locator('iframe')).toHaveAttribute('src', 'https://www.youtube.com/embed/M7lc1UVf-VE');
  await expect(form.locator('[data-campaign]')).toHaveCount(0);
  const reader = await browser.newPage();
  // Deterministic IFrame API callbacks without ad traffic or depending on YouTube availability in CI.
  await reader.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `window.YT = { Player: class {
      constructor(el, opts) {
        this.events = opts.events;
        window.playerVars = opts.playerVars;
        this.frame = document.createElement('iframe');
        el.replaceWith(this.frame);
        this.frame.addEventListener('simulate-error', () => this.events.onError({ data: 101 }));
        this.frame.addEventListener('simulate-end', () => this.events.onStateChange({ data: 0 }));
        setTimeout(() => this.events.onReady(), 0);
      }
      getIframe() { return this.frame; }
      mute() { this.frame.dataset.muted = 'yes'; }
      playVideo() { this.frame.dataset.starts = Number(this.frame.dataset.starts ?? 0) + 1; this.frame.dataset.state = 'playing'; this.events.onStateChange({ data: 1 }); }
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
      await standard.scrollIntoViewIfNeeded();
      await expect(player).toHaveAttribute('data-state', 'playing');
      expect(await reader.evaluate(() => (window as unknown as { playerVars: object }).playerVars)).toMatchObject({ controls: 0, fs: 0, rel: 0 });
      await player.dispatchEvent('simulate-end');
      await expect(player).toHaveAttribute('data-starts', '3');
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

const CLIP = 'https://ads.example.org/banner.mp4';
const BROKEN = 'https://ads.example.org/missing.mp4';
// A two-second VP9 clip in an MP4 file: the test browser has no H.264 decoder.
const clip = readFileSync(join(process.env.REPO_DIR ?? process.cwd(), 'tests/fixtures/ad-banner.mp4'));

async function serveClips(page: Page) {
  await page.route('https://ads.example.org/**', (route) => {
    if (route.request().url() === BROKEN) return route.fulfill({ status: 404, body: '' });
    const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? '');
    const start = Number(range?.[1] ?? 0);
    const end = range?.[2] ? Number(range[2]) : clip.length - 1;
    return route.fulfill({
      status: range ? 206 : 200, contentType: 'video/mp4', body: clip.subarray(start, end + 1),
      headers: { 'accept-ranges': 'bytes', ...(range ? { 'content-range': `bytes ${start}-${end}/${clip.length}` } : {}) },
    });
  });
}

test('MP4 campaigns play as silent looping banners, pause off screen, report playback and fall back to their image', async ({ page, browser }, info) => {
  test.skip(info.project.name !== 'desktop' || !STAFF_MODE || !ISOLATED, 'Only on isolated staff deployments');
  test.setTimeout(150_000);
  await signIn(page);
  const call = async (method: string, arg: unknown) => page.request.post(ADMIN + '/api/content', {
    headers: { origin: new URL(BASE).origin }, data: { method, args: [arg] },
  });
  const stamp = Date.now();
  const campaign = {
    id: 'cmp-mp4-' + stamp, name: 'QA MP4 ' + stamp, advertiser: 'QA Clip', advertiserBn: 'ক্লিপ',
    creativeSrc: '/branding/og-image.png', placementId: 'spotlight-video', videoUrl: CLIP,
    cta: 'Explore', ctaBn: 'দেখুন', href: 'https://example.org/', sponsored: true, paused: false,
    startsAt: new Date(stamp - 60000).toISOString(), endsAt: new Date(stamp + 600000).toISOString(),
  };
  const broken = { ...campaign, id: campaign.id + '-p', placementId: 'after-spotlight-video', videoUrl: BROKEN };

  await serveClips(page);
  await page.goto(ADMIN + '/advertisements');
  await page.getByRole('button', { name: 'New campaign' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel(/^Placement/).selectOption(campaign.placementId);
  await form.getByLabel(/^Video URL/).fill(CLIP);
  await expect(form.locator('video')).toHaveJSProperty('controls', false);
  await expect(form.locator('[data-campaign]')).toHaveCount(0);
  await form.getByRole('button', { name: 'Save campaign' }).click();
  await expect(form.getByText('Choose or upload an image to show when the video cannot play.')).toBeVisible();

  const context = await browser.newContext();
  const events: { t: string; c?: string }[] = [];
  // Readers' analytics skip automated browsers; this one reports, and its batches are read here instead of being stored.
  await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  await context.route('**/api/collect', (route) => {
    events.push(...(JSON.parse(route.request().postData() ?? '{"e":[]}') as { e: { t: string; c?: string }[] }).e);
    return route.fulfill({ status: 204 });
  });
  const reader = await context.newPage();
  await serveClips(reader);
  const count = (kind: string, id: string) => events.filter((e) => e.t === kind && e.c === id).length;
  try {
    for (const bad of [{ videoUrl: 'http://ads.example.org/banner.mp4' }, { videoUrl: 'https://ads.example.org/banner.html' }, { creativeSrc: '' }]) {
      expect((await call('saveCampaign', { ...campaign, ...bad })).status()).toBe(400);
    }
    for (const c of [campaign, broken]) expect((await call('saveCampaign', c)).status()).toBe(200);
    const standard = reader.locator('[data-campaign="' + campaign.id + '"]');
    const strip = reader.locator('[data-campaign="' + broken.id + '"]');
    const video = standard.locator('video');
    for (const bn of [false, true]) {
      await reader.setViewportSize(bn ? { width: 390, height: 844 } : { width: 1440, height: 900 });
      await expect.poll(async () => {
        await reader.goto(bn ? '/bn' : '/', { waitUntil: 'domcontentloaded' });
        return (await standard.count()) + (await strip.count());
      }, { timeout: 20000 }).toBe(2);
      events.length = 0;
      await expect(standard).toContainText(bn ? 'স্পনসরড' : 'Sponsored');
      await expect(standard).toContainText(bn ? 'ক্লিপ' : 'QA Clip');
      // Nothing is downloaded before the reader gets there.
      expect(await video.getAttribute('src')).toBeNull();
      await video.scrollIntoViewIfNeeded();
      await expect(video).toHaveJSProperty('paused', false);
      const state = await video.evaluate((v: HTMLVideoElement) => [v.muted, v.loop, v.playsInline, v.controls]);
      expect(state).toEqual([true, true, true, false]);
      const box = (await video.boundingBox())!;
      expect(Math.max(Math.abs(box.width / box.height - 16 / 9), 0)).toBeLessThan(box.height <= 201 ? 1 : 0.02);
      // Loops without ending.
      const before = await video.evaluate((v: HTMLVideoElement) => v.currentTime);
      await video.evaluate((v: HTMLVideoElement) => { (window as unknown as { loops: number }).loops = 0; v.addEventListener('seeked', () => { (window as unknown as { loops: number }).loops += 1; }); });
      await reader.waitForFunction(() => (window as unknown as { loops: number }).loops >= 2, undefined, { timeout: 15000 });
      await expect(video).toHaveJSProperty('paused', false);
      expect(before).toBeGreaterThanOrEqual(0);
      await reader.evaluate(() => window.scrollTo(0, 0));
      await expect(video).toHaveJSProperty('paused', true);
      await video.scrollIntoViewIfNeeded();
      await expect(video).toHaveJSProperty('paused', false);
      await strip.scrollIntoViewIfNeeded();
      const image = strip.locator('img');
      await expect(image).toHaveAttribute('src', campaign.creativeSrc);
      await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
      await expect(strip.getByRole('link', { name: bn ? 'দেখুন' : 'Explore' })).toHaveAttribute('href', campaign.href);
      expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      // Queued events are sent every five seconds.
      await expect.poll(() => count('video_error', broken.id), { timeout: 12000 }).toBe(1);
      expect(count('imp', campaign.id)).toBe(1);
      expect(count('play', campaign.id)).toBeGreaterThanOrEqual(2);
      expect(count('pause', campaign.id)).toBeGreaterThanOrEqual(1);
      expect(count('complete', campaign.id)).toBe(1);
      await reader.route('https://example.org/**', (route) => route.fulfill({ contentType: 'text/html', body: 'ok' }));
      const [popup] = await Promise.all([context.waitForEvent('page'), standard.getByRole('link').click()]);
      await popup.close();
      await expect.poll(() => count('clk', campaign.id)).toBe(1);
    }
    // Readers who prefer reduced motion get the still image and no video download.
    await reader.emulateMedia({ reducedMotion: 'reduce' });
    await reader.goto('/', { waitUntil: 'domcontentloaded' });
    await video.scrollIntoViewIfNeeded();
    await expect(video).toHaveAttribute('poster', campaign.creativeSrc);
    expect(await video.getAttribute('src')).toBeNull();
  } finally {
    await context.close();
    for (const c of [campaign, broken]) await call('deleteCampaign', c.id);
  }
});
