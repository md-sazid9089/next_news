import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import { SESSION_COOKIE, VISITOR_COOKIE, deviceOf, dhakaDay, identify, isBot, parseEvents, referrerOf } from '../../src/analytics/core.ts';

const key = randomBytes(32);
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const base = { key, ip: '203.0.113.9', ua: UA, optOut: false, returning: false, secure: true };
const cookie = (set: string[], name: string) => set.find((c) => c.startsWith(`${name}=`))?.split(';')[0]!.split('=')[1];

describe('analytics classification', () => {
  it('drops bots, crawlers, link previews, monitors and scripted clients', () => {
    for (const ua of ['Googlebot/2.1 (+http://www.google.com/bot.html)', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/120.0 Safari/537.36', 'curl/8.5.0', 'python-requests/2.31', 'vercel-healthcheck/1.0 uptime monitor', '', undefined]) {
      assert.ok(isBot(ua), String(ua));
    }
    assert.ok(!isBot(UA));
    assert.ok(!isBot('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'));
  });

  it('classifies devices and referrers', () => {
    assert.equal(deviceOf(UA), 'mobile');
    assert.equal(deviceOf('Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X)'), 'tablet');
    assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Safari/537.36'), 'tablet');
    assert.equal(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'desktop');
    assert.deepEqual(referrerOf('https://www.google.com.bd/', 'www.nextnews.online', true), { source: 'Search', host: 'google.com.bd' });
    assert.deepEqual(referrerOf('https://m.facebook.com/story', 'www.nextnews.online', true), { source: 'Social', host: 'm.facebook.com' });
    assert.deepEqual(referrerOf('https://t.co/abc', 'www.nextnews.online', true), { source: 'Social', host: 't.co' });
    assert.deepEqual(referrerOf('https://example.org/x', 'www.nextnews.online', true), { source: 'Referral', host: 'example.org' });
    assert.deepEqual(referrerOf('', 'www.nextnews.online', true), { source: 'Direct', host: null });
    assert.deepEqual(referrerOf('https://nextnews.online/bn', 'www.nextnews.online', true), { source: 'Direct', host: null });
    assert.deepEqual(referrerOf('https://www.google.com/', 'www.nextnews.online', false), { source: 'Internal', host: null });
  });

  it('uses Bangladesh calendar days', () => {
    assert.equal(dhakaDay(Date.parse('2026-12-20T17:59:59Z')), '2026-12-20');
    assert.equal(dhakaDay(Date.parse('2026-12-20T18:00:00Z')), '2026-12-21');
  });
});

describe('analytics identity', () => {
  it('keeps one visitor across visits and never exposes the cookie or IP in the stored hash', () => {
    const now = Date.parse('2026-12-20T10:00:00Z');
    const first = identify({ ...base, cookies: {}, now });
    const vid = cookie(first.setCookies, VISITOR_COOKIE)!;
    assert.match(first.visitor, /^[0-9a-f]{32}$/);
    assert.ok(!first.visitor.includes(vid.replace(/-/g, '')) && !first.setCookies.join().includes('203.0.113.9'));
    const later = identify({ ...base, cookies: { [VISITOR_COOKIE]: vid }, now: now + 5 * 86_400_000, ip: '198.51.100.7' });
    assert.equal(later.visitor, first.visitor, 'same cookie, different IP: same visitor');
    assert.ok(first.setCookies.every((c) => /HttpOnly/.test(c) && /SameSite=Lax/.test(c) && /Secure/.test(c)));
  });

  it('continues a session within 30 idle minutes and starts a new one after', () => {
    const now = Date.parse('2026-12-20T10:00:00Z');
    const a = identify({ ...base, cookies: {}, now });
    const sid = cookie(a.setCookies, SESSION_COOKIE)!;
    const vid = cookie(a.setCookies, VISITOR_COOKIE)!;
    const b = identify({ ...base, cookies: { [VISITOR_COOKIE]: vid, [SESSION_COOKIE]: sid }, now: now + 29 * 60_000, returning: true });
    assert.equal(b.session, a.session);
    const c = identify({ ...base, cookies: { [VISITOR_COOKIE]: vid, [SESSION_COOKIE]: cookie(b.setCookies, SESSION_COOKIE) }, now: now + 58 * 60_000, returning: true });
    assert.equal(c.session, a.session, 'activity refreshes the idle timer');
    const d = identify({ ...base, cookies: { [VISITOR_COOKIE]: vid, [SESSION_COOKIE]: cookie(c.setCookies, SESSION_COOKIE) }, now: now + 89 * 60_000, returning: true });
    assert.notEqual(d.session, a.session, '31 idle minutes start a new session');
    assert.equal(d.visitor, a.visitor);
    assert.deepEqual([a.newSession, b.newSession, d.newSession], [true, false, true]);
    const ping = identify({ ...base, cookies: { [VISITOR_COOKIE]: vid, [SESSION_COOKIE]: cookie(d.setCookies, SESSION_COOKIE) }, now: now + 200 * 60_000, returning: true, views: false });
    assert.equal(cookie(ping.setCookies, SESSION_COOKIE), undefined, 'a late ping does not open a session');
  });

  it('falls back to a daily keyed IP hash when cookies are refused, and sets none on opt-out', () => {
    const now = Date.parse('2026-12-20T10:00:00Z');
    const optOut = identify({ ...base, cookies: { [VISITOR_COOKIE]: randomUUID() }, now, optOut: true });
    assert.deepEqual(optOut.setCookies, []);
    assert.equal(identify({ ...base, cookies: {}, now: now + 60_000, optOut: true }).visitor, optOut.visitor, 'same IP and browser, same day');
    assert.notEqual(identify({ ...base, cookies: {}, now: now + 86_400_000, optOut: true }).visitor, optOut.visitor, 'rotates daily');
    assert.notEqual(identify({ ...base, key: randomBytes(32), cookies: {}, now, optOut: true }).visitor, optOut.visitor, 'keyed');
    const blocked = identify({ ...base, cookies: {}, now, returning: true });
    assert.equal(blocked.visitor, optOut.visitor, 'cookie never came back: IP fallback, not a new visitor per page');
  });
});

describe('analytics events', () => {
  it('validates, caps and de-duplicates a batch', () => {
    const id = randomUUID();
    const r = parseEvents({ e: [
      { t: 'pv', id, p: '/bn/news', n: 1, r: 'https://google.com/' },
      { t: 'pv', id, p: '/bn/news', n: 1 },
      { t: 'pv', id: randomUUID(), p: 'javascript:alert(1)', n: 1 },
      { t: 'pv', id: 'not-a-uuid', p: '/', n: 1 },
      { t: 'eng', id, ms: 99_999_999 },
      { t: 'imp', id: randomUUID(), c: 'cmp-1' },
      { t: 'clk', id: randomUUID(), c: '<script>' },
      ...Array.from({ length: 60 }, () => ({ t: 'imp', id: randomUUID(), c: 'cmp-2' })),
    ] });
    assert.equal(r.views.length, 1);
    assert.equal(r.engaged[0]!.ms, 30 * 60_000);
    assert.equal(r.ads.length, 40 - 7 + 1);
    assert.deepEqual(parseEvents('nonsense'), { views: [], engaged: [], ads: [] });
  });
});
