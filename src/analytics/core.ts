/**
 * First-party analytics core. Plain TypeScript with no framework imports, so the unit and database tests run it
 * directly. Nothing here stores an IP address or a cookie value: visitors and sessions are kept as keyed HMACs.
 */
import { createHmac, randomUUID } from 'node:crypto';

export interface Queryable {
  query<R extends object = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: R[] }>;
}

export const VISITOR_COOKIE = 'tnn_vid';
export const SESSION_COOKIE = 'tnn_sid';
/** A session ends after 30 minutes without a page view or engagement ping. */
export const SESSION_IDLE_SECONDS = 30 * 60;
/** Under 13 months, the usual limit for consent-exempt audience measurement cookies. */
const VISITOR_MAX_AGE = 390 * 86_400;
export const MAX_EVENTS = 40;
/** Engaged time per page view is capped at the session idle limit. */
const MAX_ENGAGED_MS = SESSION_IDLE_SECONDS * 1000;
/** Single-page sessions with less engagement than this count as bounces. */
export const BOUNCE_ENGAGED_MS = 10_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CAMPAIGN = /^[A-Za-z0-9_-]{1,64}$/;
const BOT = /bot|crawl|spider|slurp|archiver|facebookexternalhit|facebookcatalog|embedly|whatsapp|telegram|discord|skype|preview|headless|phantom|puppeteer|playwright|selenium|webdriver|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|statuscake|vercel|curl|wget|python|httpclient|http-client|go-http|java\/|okhttp|node-fetch|axios|undici|libwww|scrapy|feedfetcher|rss|validator/i;

export const isBot = (ua: string | null | undefined): boolean => !ua || ua.length < 25 || BOT.test(ua);

export function deviceOf(ua: string): 'mobile' | 'tablet' | 'desktop' {
  if (/ipad|tablet|kindle|silk|playbook|android(?!.*mobile)/i.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return 'mobile';
  return 'desktop';
}

export type Source = 'Search' | 'Social' | 'Referral' | 'Direct' | 'Internal';
const SEARCH = /(^|\.)(google\.[a-z.]+|bing\.com|yahoo\.com|duckduckgo\.com|yandex\.[a-z]+|baidu\.com|ecosia\.org|search\.brave\.com|startpage\.com)$/;
const SOCIAL = /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com|instagram\.com|x\.com|t\.co|twitter\.com|linkedin\.com|lnkd\.in|youtube\.com|whatsapp\.com|wa\.me|t\.me|telegram\.org|reddit\.com|pinterest\.com|tiktok\.com|threads\.net)$/;

/** Where a session's first page view came from. Only entry views carry a source; later views are internal. */
export function referrerOf(ref: string, ownHost: string, entry: boolean): { source: Source; host: string | null } {
  if (!entry) return { source: 'Internal', host: null };
  let host: string;
  try {
    const u = new URL(ref);
    if (u.protocol === 'android-app:') return { source: /google/.test(u.hostname) ? 'Search' : 'Referral', host: u.hostname.slice(0, 100) };
    if (!/^https?:$/.test(u.protocol)) return { source: 'Direct', host: null };
    host = u.hostname.toLowerCase().replace(/^www\./, '').slice(0, 100);
  } catch {
    return { source: 'Direct', host: null };
  }
  if (host === ownHost.toLowerCase().replace(/^www\./, '')) return { source: 'Direct', host: null };
  return { source: SEARCH.test(host) ? 'Search' : SOCIAL.test(host) ? 'Social' : 'Referral', host };
}

/** Calendar day in Bangladesh (UTC+6, no daylight saving). */
export const dhakaDay = (ms: number) => new Date(ms + 6 * 3_600_000).toISOString().slice(0, 10);

const mac = (key: Buffer, value: string) => createHmac('sha256', key).update(value).digest().subarray(0, 16).toString('hex');

export interface IdentifyInput {
  cookies: Record<string, string | undefined>;
  now: number;
  key: Buffer;
  /** Client IP from the hosting platform only (never a client-supplied header); null when unknown. */
  ip: string | null;
  ua: string;
  /** Global Privacy Control or Do Not Track: no cookies are set or read. */
  optOut: boolean;
  /** The tab has already sent a page view, so a missing visitor cookie means cookies are blocked. */
  returning: boolean;
  secure: boolean;
  /** The batch holds a page view; batches of only pings or ad events never start a session. */
  views?: boolean;
}
export interface Identity {
  visitor: string;
  session: string;
  setCookies: string[];
  /** True when this request starts a session; undefined when that is unknown (no cookies). */
  newSession?: boolean;
}

/**
 * Visitor: the first-party `tnn_vid` cookie (random UUID). When cookies are refused or blocked, a daily-rotating HMAC
 * of IP + user agent stands in, so one browser is not counted on every page; it can never be reversed or joined
 * across days. Session: the `tnn_sid` cookie (UUID + last activity), replaced after 30 idle minutes.
 */
export function identify(i: IdentifyInput): Identity {
  const day = dhakaDay(i.now);
  const nowSec = Math.floor(i.now / 1000);
  const attrs = `Path=/; SameSite=Lax; HttpOnly${i.secure ? '; Secure' : ''}`;
  const vidCookie = i.optOut ? undefined : i.cookies[VISITOR_COOKIE];
  const cookiesWork = !i.optOut && !(i.returning && !vidCookie);
  const fallback = `fp|${day}|${i.ip ?? randomUUID()}|${i.ua}`;
  const vid = vidCookie && UUID.test(vidCookie) ? vidCookie : cookiesWork ? randomUUID() : null;
  const setCookies: string[] = [];
  if (vid && cookiesWork) setCookies.push(`${VISITOR_COOKIE}=${vid}; Max-Age=${VISITOR_MAX_AGE}; ${attrs}`);

  const [sidRaw, lastRaw] = (i.optOut ? '' : i.cookies[SESSION_COOKIE] ?? '').split('.');
  const fresh = sidRaw && UUID.test(sidRaw) && nowSec - Number(lastRaw) >= 0 && nowSec - Number(lastRaw) <= SESSION_IDLE_SECONDS;
  let session: string;
  let newSession: boolean | undefined;
  if (cookiesWork) {
    const sid = fresh ? sidRaw! : randomUUID();
    if (fresh || i.views !== false) setCookies.push(`${SESSION_COOKIE}=${sid}.${nowSec}; Max-Age=${SESSION_IDLE_SECONDS}; ${attrs}`);
    session = mac(i.key, `s|${sid}`);
    newSession = !fresh;
  } else {
    session = mac(i.key, `${fallback}|${Math.floor(nowSec / SESSION_IDLE_SECONDS)}`);
  }
  return { visitor: mac(i.key, vid ? `v|${vid}` : fallback), session, setCookies, newSession };
}

export interface PageInfo { lang: 'en' | 'bn'; articleId: string | null; category: string | null }

interface PageView { id: string; path: string; n: number; ref: string }
interface Engagement { id: string; ms: number }
interface AdEvent { id: string; campaign: string; kind: 'imp' | 'clk' | 'play' | 'pause' | 'complete' | 'video_error' }

/** Validates a client batch; anything malformed is dropped rather than trusted. */
export function parseEvents(body: unknown): { views: PageView[]; engaged: Engagement[]; ads: AdEvent[] } {
  const out = { views: [] as PageView[], engaged: [] as Engagement[], ads: [] as AdEvent[] };
  const list = (body as { e?: unknown })?.e;
  if (!Array.isArray(list)) return out;
  const seen = new Set<string>();
  for (const raw of list.slice(0, MAX_EVENTS)) {
    const e = raw as Record<string, unknown>;
    if (!e || typeof e.id !== 'string' || !UUID.test(e.id)) continue;
    const dedupe = `${e.t}|${e.id}|${e.c ?? ''}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    if (e.t === 'pv' && typeof e.p === 'string' && /^\/[^\s<>"]{0,299}$/.test(e.p) && Number.isInteger(e.n) && (e.n as number) >= 1) {
      out.views.push({ id: e.id, path: e.p, n: e.n as number, ref: typeof e.r === 'string' ? e.r.slice(0, 500) : '' });
    } else if (e.t === 'eng' && typeof e.ms === 'number' && Number.isFinite(e.ms) && e.ms > 0) {
      out.engaged.push({ id: e.id, ms: Math.min(Math.round(e.ms), MAX_ENGAGED_MS) });
    } else if ((e.t === 'imp' || e.t === 'clk' || e.t === 'play' || e.t === 'pause' || e.t === 'complete' || e.t === 'video_error') && typeof e.c === 'string' && CAMPAIGN.test(e.c)) {
      out.ads.push({ id: e.id, campaign: e.c, kind: e.t });
    }
  }
  return out;
}

export interface IngestInput {
  body: unknown;
  identity: Identity;
  ua: string;
  ownHost: string;
  now: number;
  /** Public page details for a path, or null when the path is not a reader page (admin, API, unknown). */
  page: (path: string) => Promise<PageInfo | null>;
}

/** Writes one batch with at most three statements. Client event IDs are primary keys, so retries never double count. */
export async function ingest(db: Queryable, input: IngestInput): Promise<{ views: number; engaged: number; ads: number }> {
  const { views, engaged, ads } = parseEvents(input.body);
  const day = dhakaDay(input.now);
  const { visitor, session } = input.identity;
  const device = deviceOf(input.ua);
  let stored = 0;

  const rows: unknown[][] = [];
  let entered = false;
  for (const v of views) {
    const page = await input.page(v.path);
    if (!page) continue;
    // A session's first view is its entry, and only an entry carries a traffic source.
    const entry: boolean = input.identity.newSession === undefined ? v.n === 1 : input.identity.newSession && !entered;
    entered ||= entry;
    const ref = referrerOf(v.ref, input.ownHost, entry);
    rows.push([v.id, day, visitor, session, v.path, page.lang, page.articleId, page.category, device, ref.source, ref.host, entry]);
  }
  if (rows.length) {
    const values = rows.map((_, r) => `(${Array.from({ length: 12 }, (_, c) => {
      const p = `$${r * 12 + c + 1}`;
      return c === 2 || c === 3 ? `decode(${p}, 'hex')` : c === 1 ? `${p}::date` : p;
    }).join(', ')})`);
    const res = await db.query<{ id: string }>(
      `INSERT INTO analytics.pageviews (id, day, visitor, session, path, lang, article_id, category, device, ref_source, ref_host, entry)
       VALUES ${values.join(', ')} ON CONFLICT (id) DO NOTHING RETURNING id`,
      rows.flat(),
    );
    stored = res.rows.length;
  }

  let engagedCount = 0;
  if (engaged.length) {
    // A view's random ID is known only to the tab that recorded it (the visitor hash may change when cookies are
    // blocked), so the ID authorises the update; only views from the last two days can be extended.
    const res = await db.query<{ id: string }>(
      `UPDATE analytics.pageviews p SET engaged_ms = GREATEST(p.engaged_ms, v.ms)
       FROM unnest($1::uuid[], $2::int[]) AS v(id, ms)
       WHERE p.id = v.id AND p.day >= $3::date - 1 RETURNING p.id`,
      [engaged.map((e) => e.id), engaged.map((e) => e.ms), day],
    );
    engagedCount = res.rows.length;
  }

  let adCount = 0;
  if (ads.length) {
    const res = await db.query<{ id: string }>(
      `INSERT INTO analytics.ad_events (id, day, visitor, campaign_id, kind)
       SELECT id, $1::date, decode($2, 'hex'), campaign_id, kind FROM unnest($3::uuid[], $4::text[], $5::text[]) AS e(id, campaign_id, kind)
       ON CONFLICT (id) DO NOTHING RETURNING id`,
      [day, visitor, ads.map((a) => a.id), ads.map((a) => a.campaign), ads.map((a) => a.kind)],
    );
    adCount = res.rows.length;
  }
  return { views: stored, engaged: engagedCount, ads: adCount };
}

export interface Report {
  rangeDays: number;
  pageViews: number;
  uniqueVisitors: number;
  sessions: number;
  avgEngagedSeconds: number;
  bounceRate: number;
  daily: { date: string; views: number; visitors: number }[];
  popular: { articleId: string; views: number; engagedSeconds: number }[];
  sections: { category: string; views: number }[];
  languages: { en: number; bn: number };
  devices: { desktop: number; mobile: number; tablet: number };
  referrers: { source: string; views: number }[];
  referrerHosts: { host: string; views: number }[];
  ads: { campaignId: string; impressions: number; clicks: number }[];
  firstDay: string | null;
}

/**
 * Aggregates for the last `rangeDays` Bangladesh days (today included). Every query is an indexed range scan on `day`
 * returning a handful of grouped rows; nothing returns raw events.
 */
export async function report(db: Queryable, rangeDays: number, now: number): Promise<Report> {
  const from = dhakaDay(now - (rangeDays - 1) * 86_400_000);
  const r = `FROM analytics.pageviews WHERE day >= $1::date`;
  const n = (v: unknown) => Number(v ?? 0);
  const [totals, sessions, daily, popular, sections, langs, devices, refs, hosts, ads, first] = await Promise.all([
    db.query(`SELECT count(*) AS views, count(DISTINCT visitor) AS visitors ${r}`, [from]),
    db.query(`SELECT count(*) AS sessions, count(*) FILTER (WHERE views = 1 AND engaged < ${BOUNCE_ENGAGED_MS}) AS bounces, coalesce(sum(engaged), 0) AS engaged
              FROM (SELECT session, count(*) AS views, sum(engaged_ms) AS engaged ${r} GROUP BY session) s`, [from]),
    db.query(`SELECT day::text AS day, count(*) AS views, count(DISTINCT visitor) AS visitors ${r} GROUP BY day`, [from]),
    db.query(`SELECT article_id, count(*) AS views, avg(engaged_ms) AS engaged ${r} AND article_id IS NOT NULL GROUP BY article_id ORDER BY views DESC, article_id LIMIT 10`, [from]),
    db.query(`SELECT category, count(*) AS views ${r} AND category IS NOT NULL GROUP BY category ORDER BY views DESC LIMIT 20`, [from]),
    db.query(`SELECT lang AS k, count(*) AS views ${r} GROUP BY lang`, [from]),
    db.query(`SELECT device AS k, count(*) AS views ${r} GROUP BY device`, [from]),
    db.query(`SELECT ref_source AS k, count(*) AS views ${r} AND entry GROUP BY ref_source ORDER BY views DESC`, [from]),
    db.query(`SELECT ref_host AS k, count(*) AS views ${r} AND entry AND ref_host IS NOT NULL GROUP BY ref_host ORDER BY views DESC LIMIT 10`, [from]),
    db.query(`SELECT campaign_id, count(*) FILTER (WHERE kind = 'imp') AS imp, count(*) FILTER (WHERE kind = 'clk') AS clk
              FROM analytics.ad_events WHERE day >= $1::date AND kind IN ('imp', 'clk') GROUP BY campaign_id`, [from]),
    db.query(`SELECT min(day)::text AS day FROM analytics.pageviews`),
  ]);
  type Row = Record<string, unknown>;
  const t = totals.rows[0] as Row | undefined;
  const s = sessions.rows[0] as Row | undefined;
  const byDay = new Map((daily.rows as Row[]).map((d) => [String(d.day), d]));
  const counts = <K extends string>(rows: Row[], keys: readonly K[]) =>
    Object.fromEntries(keys.map((k) => [k, n(rows.find((x) => x.k === k)?.views)])) as Record<K, number>;
  const sessionCount = n(s?.sessions);
  return {
    rangeDays,
    pageViews: n(t?.views),
    uniqueVisitors: n(t?.visitors),
    sessions: sessionCount,
    avgEngagedSeconds: sessionCount ? n(s?.engaged) / 1000 / sessionCount : 0,
    bounceRate: sessionCount ? n(s?.bounces) / sessionCount : 0,
    daily: Array.from({ length: rangeDays }, (_, i) => {
      const date = dhakaDay(now - (rangeDays - 1 - i) * 86_400_000);
      const d = byDay.get(date);
      return { date, views: n(d?.views), visitors: n(d?.visitors) };
    }),
    popular: (popular.rows as Row[]).map((p) => ({ articleId: String(p.article_id), views: n(p.views), engagedSeconds: n(p.engaged) / 1000 })),
    sections: (sections.rows as Row[]).map((x) => ({ category: String(x.category), views: n(x.views) })),
    languages: counts(langs.rows as Row[], ['en', 'bn'] as const),
    devices: counts(devices.rows as Row[], ['desktop', 'mobile', 'tablet'] as const),
    referrers: (refs.rows as Row[]).map((x) => ({ source: String(x.k), views: n(x.views) })),
    referrerHosts: (hosts.rows as Row[]).map((x) => ({ host: String(x.k), views: n(x.views) })),
    ads: (ads.rows as Row[]).map((a) => ({ campaignId: String(a.campaign_id), impressions: n(a.imp), clicks: n(a.clk) })),
    firstDay: ((first.rows[0] as Row | undefined)?.day as string | null) ?? null,
  };
}

/** Deletes events older than the retention window (in Bangladesh days). */
export async function purge(db: Queryable, retentionDays: number, now: number): Promise<void> {
  const cutoff = dhakaDay(now - retentionDays * 86_400_000);
  await db.query(`DELETE FROM analytics.pageviews WHERE day < $1::date`, [cutoff]);
  await db.query(`DELETE FROM analytics.ad_events WHERE day < $1::date`, [cutoff]);
}

/** Campaign totals over the retention window, including player state transitions. */
export async function adTotals(db: Queryable) {
  const { rows } = await db.query<{ campaign_id: string; imp: string; clk: string; plays: string; pauses: string; completions: string; errors: string }>(
    `SELECT campaign_id, count(*) FILTER (WHERE kind = 'imp') AS imp, count(*) FILTER (WHERE kind = 'clk') AS clk,
       count(*) FILTER (WHERE kind = 'play') AS plays, count(*) FILTER (WHERE kind = 'pause') AS pauses,
       count(*) FILTER (WHERE kind = 'complete') AS completions, count(*) FILTER (WHERE kind = 'video_error') AS errors
     FROM analytics.ad_events GROUP BY campaign_id`,
  );
  return new Map(rows.map((r) => [r.campaign_id, {
    impressions: Number(r.imp), clicks: Number(r.clk), plays: Number(r.plays), pauses: Number(r.pauses),
    completions: Number(r.completions), videoErrors: Number(r.errors),
  }]));
}
