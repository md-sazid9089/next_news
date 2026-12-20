import { createHmac } from 'node:crypto';
import type { AdminArticle, AdminCategory, AnalyticsSummary, Campaign } from '@/admin/types';
import { ADMIN_INTERNAL_PREFIX, isWithin } from '@/admin/paths';
import { adminBasePath } from '@/admin/server/config';
import { hasDatabase } from '@/cms/client';
import { brand } from '@/config/brand';
import { getContent } from '@/lib/content';
import { resolveRoute } from '@/lib/routing';
import { q } from '@/staff/db';
import { adTotals, purge, report, type PageInfo, type Queryable, type Report } from './core';

export const db: Queryable = { query: async (text, values) => ({ rows: (await q(text, values)) as never[] }) };

/** HMAC key for visitor and session hashes: `ANALYTICS_SECRET`, or derived from `PAYLOAD_SECRET`. Never stored. */
export function analyticsKey(): Buffer | null {
  const secret = process.env.ANALYTICS_SECRET || process.env.PAYLOAD_SECRET;
  return secret ? createHmac('sha256', secret).update('tnn-analytics-v1').digest() : null;
}

const canonicalHost = new URL(brand.siteUrl).host;

/**
 * Collection runs on production only, and only for the canonical host (not *.vercel.app aliases). Previews and local
 * runs record nothing unless `TNN_ANALYTICS=on` (for isolated testing against their own database).
 */
export function analyticsEnabled(host: string | null): boolean {
  if (!hasDatabase() || !analyticsKey() || process.env.TNN_ANALYTICS === 'off') return false;
  if (process.env.VERCEL_ENV === 'production') return host === canonicalHost;
  return process.env.TNN_ANALYTICS === 'on';
}

/** The client IP as reported by Vercel's edge (which overwrites these headers); null anywhere else. */
export function trustedIp(headers: Headers): string | null {
  if (process.env.VERCEL !== '1') return null;
  return (headers.get('x-vercel-forwarded-for') ?? headers.get('x-real-ip'))?.split(',')[0]?.trim() || null;
}

/** Edition, article and section for a reader path; null for admin, API and media paths. */
export async function pageInfo(path: string): Promise<PageInfo | null> {
  const admin = adminBasePath();
  if (/^\/(api|img|media|_next|staff)(\/|$)/.test(path) || path.startsWith(ADMIN_INTERNAL_PREFIX) || (admin && isWithin(path, admin))) return null;
  let segments: string[];
  try {
    segments = path.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  const lang = segments[0] === 'bn' ? 'bn' : 'en';
  if (lang === 'bn') segments.shift();
  if (!segments.length || segments.length > 6) return { lang, articleId: null, category: null };
  const route = resolveRoute(segments, (await getContent(lang)).articles);
  if (route.kind === 'article') return { lang, articleId: route.article.id, category: route.article.category };
  if (route.kind === 'category') return { lang, articleId: null, category: route.category.slug };
  return { lang, articleId: null, category: null };
}

/** `ANALYTICS_RETENTION_DAYS` (30–800, default 180): older events are deleted, at most once a day per instance. */
export const retentionDays = () => Math.min(800, Math.max(30, Math.round(Number(process.env.ANALYTICS_RETENTION_DAYS)) || 180));

const TTL_MS = 5 * 60_000;
const reports = new Map<number, { at: number; value: Promise<Report> }>();
let totals: { at: number; value: ReturnType<typeof adTotals> } | null = null;
let purgedAt = 0;

function cached<T>(entry: { at: number; value: Promise<T> } | null | undefined, load: () => Promise<T>, store: (e: { at: number; value: Promise<T> } | null) => void): Promise<T> {
  if (entry && Date.now() - entry.at < TTL_MS) return entry.value;
  const value = load();
  store({ at: Date.now(), value });
  value.catch(() => store(null));
  return value;
}

/** Deletes expired events at most once a day per instance; called from collection and the dashboard. */
export async function purgeExpired(): Promise<void> {
  if (Date.now() - purgedAt < 86_400_000) return;
  purgedAt = Date.now();
  await purge(db, retentionDays(), Date.now()).catch(() => { purgedAt = 0; });
}

/** Dashboard figures, cached for five minutes per range so the console never polls the database. */
export function analyticsReport(rangeDays: number): Promise<Report> {
  const days = [7, 30, 90].includes(rangeDays) ? rangeDays : 30;
  void purgeExpired();
  return cached(reports.get(days), () => report(db, days, Date.now()), (e) => (e ? reports.set(days, e) : reports.delete(days)));
}

export const campaignTotals = () => cached(totals, () => adTotals(db), (e) => { totals = e; });

export function toSummary(r: Report, data: { articles: AdminArticle[]; categories: AdminCategory[]; campaigns: Campaign[] }): AnalyticsSummary {
  const share = (v: number, total: number) => (total ? v / total : 0);
  const langs = r.languages.en + r.languages.bn;
  const devices = r.devices.desktop + r.devices.mobile + r.devices.tablet;
  const entries = r.referrers.reduce((s, x) => s + x.views, 0);
  const sections = r.sections.reduce((s, x) => s + x.views, 0);
  return {
    rangeDays: r.rangeDays,
    pageViews: r.pageViews,
    uniqueVisitors: r.uniqueVisitors,
    sessions: r.sessions,
    avgEngagedSeconds: r.avgEngagedSeconds,
    bounceRate: r.bounceRate,
    daily: r.daily,
    popular: r.popular.map((p) => {
      const a = data.articles.find((x) => x.id === p.articleId);
      return { ...p, headline: a?.versions.en?.headline || a?.versions.bn?.headline || p.articleId, category: a?.category ?? '' };
    }),
    sections: r.sections.map((x) => ({ ...x, name: data.categories.find((c) => c.slug === x.category)?.name ?? x.category, share: share(x.views, sections) })),
    languages: { en: share(r.languages.en, langs), bn: share(r.languages.bn, langs) },
    devices: { desktop: share(r.devices.desktop, devices), mobile: share(r.devices.mobile, devices), tablet: share(r.devices.tablet, devices) },
    referrers: r.referrers.map((x) => ({ source: x.source, share: share(x.views, entries) })),
    referrerHosts: r.referrerHosts,
    ads: r.ads
      .map((a) => ({ ...a, name: data.campaigns.find((c) => c.id === a.campaignId)?.name ?? a.campaignId, ctr: share(a.clicks, a.impressions) }))
      .sort((a, b) => b.impressions - a.impressions),
    trackingSince: r.firstDay,
  };
}

