/**
 * Runs the real ingest/report SQL against a throwaway PostgreSQL (never production):
 *   ANALYTICS_TEST_DATABASE_URL=postgres://… node --experimental-strip-types --test tests/unit/analytics.db.test.ts
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, describe, it } from 'node:test';
import { SESSION_COOKIE, VISITOR_COOKIE, adTotals, identify, ingest, purge, report, type PageInfo, type Queryable } from '../../src/analytics/core.ts';

const url = process.env.ANALYTICS_TEST_DATABASE_URL;
const require = createRequire(import.meta.url);
const pgDir = readdirSync('node_modules/.pnpm').find((d) => /^pg@\d/.test(d));
const key = randomBytes(32);
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const page = async (p: string): Promise<PageInfo | null> => (p.startsWith('/api') ? null : { lang: p.startsWith('/bn') ? 'bn' : 'en', articleId: p.includes('/news/') ? p.split('/').pop()! : null, category: p.includes('/news/') ? 'politics' : null });
const cookieOf = (set: string[], name: string) => set.find((c) => c.startsWith(`${name}=`))?.split(';')[0]!.split('=')[1];

describe('analytics against PostgreSQL', { skip: !url || !pgDir ? 'set ANALYTICS_TEST_DATABASE_URL' : false }, () => {
  const { Pool } = require(`../../node_modules/.pnpm/${pgDir}/node_modules/pg`);
  const pool = new Pool({ connectionString: url });
  const db: Queryable = { query: (t, v) => pool.query(t, v) };

  before(async () => {
    await pool.query('DROP SCHEMA IF EXISTS analytics CASCADE');
    for (const migration of ['20261221_000000_analytics', '20261221_010000_video_ads']) {
      const src = readFileSync('src/migrations/' + migration + '.ts', 'utf8');
      await pool.query(src.slice(src.indexOf('sql`') + 4, src.indexOf('`);')));
    }
  });
  after(() => pool.end());

  /** One browser: keeps its cookies like a real one. */
  function browser(ua: string, ip: string) {
    const jar: Record<string, string | undefined> = {};
    let n = 0;
    return async (path: string, at: number, ref = '', extra: object[] = []) => {
      n += 1;
      const id = identify({ cookies: jar, now: at, key, ip, ua, optOut: false, returning: n > 1, secure: true, views: true });
      for (const name of [VISITOR_COOKIE, SESSION_COOKIE]) jar[name] = cookieOf(id.setCookies, name) ?? jar[name];
      const pv = { t: 'pv', id: randomUUID(), p: path, n, r: n === 1 ? ref : '' };
      const body = { e: [pv, ...extra] };
      const res = await ingest(db, { body, identity: id, ua, ownHost: 'www.nextnews.online', now: at, page });
      return { pv, id, res, body };
    };
  }

  it('counts visitors, sessions, engagement, bounces, editions, ads and date ranges', async () => {
    const now = Date.parse('2026-12-20T08:00:00Z');
    const a = browser(CHROME, '203.0.113.1');
    const first = await a('/', now, 'https://www.google.com/');
    // Retried batch: same event IDs, nothing double counted.
    assert.equal((await ingest(db, { body: first.body, identity: first.id, ua: CHROME, ownHost: 'www.nextnews.online', now, page })).views, 0);
    const second = await a('/politics/news/story-1', now + 60_000, '', [{ t: 'imp', id: randomUUID(), c: 'cmp-a' }, { t: 'clk', id: randomUUID(), c: 'cmp-a' }]);
    await ingest(db, { body: { e: [{ t: 'eng', id: second.pv.id, ms: 40_000 }] }, identity: second.id, ua: CHROME, ownHost: 'www.nextnews.online', now, page });
    // Engagement for an unknown view ID changes nothing.
    const other = browser(IPHONE, '198.51.100.2');
    const o = await other('/bn', now + 120_000, 'https://m.facebook.com/', [{ t: 'imp', id: randomUUID(), c: 'cmp-a' }]);
    assert.equal((await ingest(db, { body: { e: [{ t: 'eng', id: randomUUID(), ms: 1_000_000 }] }, identity: o.id, ua: IPHONE, ownHost: 'www.nextnews.online', now, page })).engaged, 0);
    // Visitor A returns after 2 idle hours: same visitor, new session. Then 10 days ago, a visit outside the 7-day range.
    await a('/bn/politics/news/story-1', now + 2 * 3_600_000);
    await browser(CHROME, '192.0.2.3')('/politics', now - 10 * 86_400_000);
    // Admin/API paths are never recorded.
    assert.equal((await browser(CHROME, '192.0.2.4')('/api/health', now)).res.views, 0);

    const playback = { e: ['play', 'pause', 'complete', 'video_error'].map((t) => ({ t, id: randomUUID(), c: 'cmp-a' })) };
    for (let retry = 0; retry < 2; retry++) {
      await ingest(db, { body: playback, identity: first.id, ua: CHROME, ownHost: 'www.nextnews.online', now, page });
    }
    assert.deepEqual((await adTotals(db)).get('cmp-a'), { impressions: 2, clicks: 1, plays: 1, pauses: 1, completions: 1, videoErrors: 1 });
    const week = await report(db, 7, now + 3 * 3_600_000);
    assert.equal(week.pageViews, 4);
    assert.equal(week.uniqueVisitors, 2);
    assert.equal(week.sessions, 3);
    assert.equal(week.avgEngagedSeconds, 40 / 3);
    assert.equal(week.bounceRate, 2 / 3, 'two single-page sessions under 10 s');
    assert.deepEqual(week.languages, { en: 2, bn: 2 });
    assert.deepEqual(week.devices, { desktop: 3, mobile: 1, tablet: 0 });
    assert.deepEqual(new Set(week.referrers.map((r) => `${r.source}:${r.views}`)), new Set(['Search:1', 'Social:1', 'Direct:1']));
    assert.deepEqual(week.popular, [{ articleId: 'story-1', views: 2, engagedSeconds: 20 }]);
    assert.deepEqual(week.ads, [{ campaignId: 'cmp-a', impressions: 2, clicks: 1 }]);
    assert.equal(week.daily.length, 7);
    assert.equal(week.daily.at(-1)!.date, '2026-12-20');
    assert.equal(week.daily.at(-1)!.views, 4);

    const month = await report(db, 30, now + 3 * 3_600_000);
    assert.equal(month.pageViews, 5);
    assert.equal(month.uniqueVisitors, 3);
    assert.equal((await report(db, 90, now)).daily.length, 90);

    await purge(db, 7, now);
    assert.equal((await report(db, 30, now + 3 * 3_600_000)).pageViews, 4, 'retention removes the 10-day-old view');
  });
});
