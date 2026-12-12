/**
 * Public content source (server only). Reads published articles and the published
 * homepage layout from the database, or the bundled demo data when none is set up.
 */
import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import { applySchedule, findRows, readDoc } from '@/cms/store';
import { sanitizeHtml } from '@/cms/sanitize';
import { readerBodyHtml } from '@/lib/bodyHtml';
import { hasDatabase } from '@/cms/client';
import type { AdminArticle, HomepageConfig, Lang } from '@/admin/types';
import { articles as bundled } from '@/data/articles';
import { homepage as bundledHome } from '@/data/homepage';
import { banglaSectionLabel, localizeArticle, localizeImage, localizeRegion, prefixBn } from '@/i18n/content';
import type { Locale } from '@/i18n/config';
import { sectionLabel, sortByDate } from '@/lib/articles';
import type { Article } from '@/types/article';

const SECTION_ORDER = ['masthead', 'top-news', 'lead', 'carousel', 'supporting', 'campaign', 'spotlight', 'columns', 'feature', 'regional', 'editors-pick', 'multimedia', 'missed', 'pictures'];
const FALLBACK_IMAGE = '/branding/header-banner-poster.webp';

export interface HomeContent {
  /** Enabled section ids in display order. */
  order: string[];
  mastheadStories: Article[];
  topNews: Article[];
  lead?: Article;
  carousel: Article[];
  supporting: { withImage: Article[]; textOnly: Article[] };
  spotlight: { large: Article[]; small: Article[] };
  columns: ((typeof bundledHome.categoryColumns)[number] & { articles: Article[] })[];
  feature: Article[][];
  editorsPick: Article[];
  slowReads: Article[];
  multimedia: Article[];
  missed: { lead?: Article; beside: Article[]; imageRow: Article[]; textRow: Article[] };
}

export interface SearchFilters {
  q?: string;
  division?: string;
  district?: string;
}

interface Dataset {
  en: Article[];
  bn: Article[];
  home: HomepageConfig | null;
  /** When the next scheduled version goes live (ms since epoch), if any. */
  nextGoLive?: number;
}

/** Newsroom records keep only editable fields; layout extras for demo stories come from the bundle. */
const bundledById = new Map(bundled.map((a) => [a.id, a]));

function toArticle(record: AdminArticle, lang: Lang, slug: string): Article | null {
  const version = record.versions[lang];
  if (!version || version.status !== 'published') return null;
  const extra = record.origin === 'site' ? bundledById.get(record.id) : undefined;
  const image = record.image?.src
    ? {
        src: record.image.src,
        alt: (lang === 'bn' && record.image.altBn) || record.image.alt,
        caption: (lang === 'bn' && record.image.captionBn) || record.image.caption || undefined,
        position: record.image.focal
          ? `${Math.round(record.image.focal.x * 100)}% ${Math.round(record.image.focal.y * 100)}%`
          : extra?.image.src === record.image.src ? extra.image.position : undefined,
      }
    : { src: FALLBACK_IMAGE, alt: '' };
  const breaking = Boolean(record.breaking?.active && (!record.breaking.expiresAt || Date.parse(record.breaking.expiresAt) > Date.now()));
  const base: Article = {
    id: record.id,
    ...(breaking ? { breaking: true } : {}),
    slug,
    headline: version.headline,
    prefix: record.prefix || undefined,
    summary: version.excerpt,
    category: record.category,
    subcategory: record.subcategory || undefined,
    authorId: record.authorId,
    image,
    publishedAt: version.publishedAt ?? version.updatedAt,
    updatedAt: version.updatedAt,
    type: record.type,
    body: [],
    bodyHtml: readerBodyHtml(sanitizeHtml(version.body)),
    relatedIds: [],
    region: extra?.region,
    byline: extra?.byline,
    duration: extra?.duration,
  };
  if (lang === 'en') return base;
  return {
    ...base,
    prefix: base.prefix ? prefixBn[base.prefix] ?? base.prefix : undefined,
    image: extra ? localizeImage(image, 'bn') : image,
    region: localizeRegion(base.region, 'bn'),
    sectionLabel: banglaSectionLabel(base),
    locale: 'bn',
  };
}

function withRelated(list: Article[]): Article[] {
  return list.map((a) => ({ ...a, relatedIds: list.filter((o) => o.id !== a.id && o.category === a.category).slice(0, 4).map((o) => o.id) }));
}

async function loadFromDatabase(): Promise<Dataset> {
  const [rows, home] = await Promise.all([findRows('article'), readDoc<HomepageConfig>('homepage-live')]);
  const en: Article[] = [];
  const bn: Article[] = [];
  const used = new Set<string>();
  const now = Date.now();
  let nextGoLive: number | undefined;
  for (const row of rows) {
    const record = applySchedule(row.data as AdminArticle, now);
    for (const version of Object.values(record.versions)) {
      // Still scheduled after `applySchedule`, so its time is in the future.
      const at = version?.status === 'scheduled' && version.scheduledFor ? new Date(version.scheduledFor).getTime() : NaN;
      if (at && (!nextGoLive || at < nextGoLive)) nextGoLive = at;
    }
    // A breaking banner's end time also refreshes pages promptly, like a scheduled go-live.
    const ends = record.breaking?.active && record.breaking.expiresAt ? Date.parse(record.breaking.expiresAt) : NaN;
    if (ends > now && (!nextGoLive || ends < nextGoLive)) nextGoLive = ends;
    // Both languages share one URL slug so the language switch lands on the same story.
    let slug = record.versions.en?.seo.slug || record.versions.bn?.seo.slug || record.id.toLowerCase();
    if (used.has(slug)) slug = `${slug}-${record.id.toLowerCase()}`;
    used.add(slug);
    const english = toArticle(record, 'en', slug);
    if (english) en.push(english);
    // No English stand-in on the Bangla site: a story without a published Bangla version shows a clear notice instead.
    const bangla = toArticle(record, 'bn', slug);
    if (bangla) bn.push(bangla);
  }
  return { en: withRelated(sortByDate(en)), bn: withRelated(sortByDate(bn)), home, nextGoLive };
}

/** How long public pages are cached (the `revalidate` of the `[locale]` routes). */
const PAGE_TTL_SECONDS = 60;

/**
 * Scheduled stories go live with no admin write to invalidate the cache, so a page rendered shortly before a go-live is
 * cached only until that moment: `unstable_cache` with a `revalidate` shortens the cache lifetime of the page being
 * rendered. The first request after the go-live refreshes the page instead of it waiting out the full lifetime.
 */
async function expireAt(time: number | undefined) {
  const seconds = time ? Math.ceil((time - Date.now()) / 1000) : Infinity;
  if (seconds >= PAGE_TTL_SECONDS) return;
  await unstable_cache(async () => time, ['tnn-next-go-live', String(time)], { revalidate: Math.max(1, seconds) })();
}

let memo: { at: number; data: Promise<Dataset> } | null = null;

export function clearContentCache() {
  memo = null;
}

function loadDataset(): Promise<Dataset> {
  if (!hasDatabase()) {
    return Promise.resolve({ en: bundled, bn: bundled.map((a) => localizeArticle(a, 'bn')), home: null });
  }
  // During `next build`, the many concurrent page renders share one query. At runtime every render reads fresh data
  // (React `cache` still dedupes within a request); a cross-request memo could re-cache content an admin write had
  // just invalidated on another instance.
  if (process.env.NEXT_PHASE !== 'phase-production-build') return loadFromDatabase();
  if (!memo || Date.now() - memo.at > 3000) {
    const data = loadFromDatabase();
    memo = { at: Date.now(), data };
    data.catch(() => clearContentCache());
  }
  return memo.data;
}

function buildHome(config: HomepageConfig | null, locale: Locale, list: Article[]): HomeContent {
  const byId = new Map(list.map((a) => [a.id, a]));
  const pick = (ids: readonly (string | null)[]) => ids.flatMap((id) => (id ? byId.get(id) ?? [] : []));
  const enabled = (section: string) => config?.sections[section]?.enabled[locale] !== false;

  /** Stories for a section: the editor's slots when a layout is saved, else the bundled defaults. */
  const slots = (section: string, prefix: string, fallback: readonly string[]) => {
    if (!enabled(section)) return [];
    const saved = config?.sections[section];
    if (!saved) return pick(fallback);
    // Single slots are named after the prefix itself (`missed-lead`); lists are numbered (`top-1`).
    return pick(saved.slots.filter((s) => s.id === prefix || s.id.startsWith(`${prefix}-`)).map((s) => s.articleId));
  };

  const h = bundledHome;
  const lead = slots('lead', 'lead', [h.lead])[0] ?? (enabled('lead') ? list.find((a) => a.type !== 'video') : undefined);
  return {
    order: (config?.desktopOrder ?? SECTION_ORDER).filter(enabled),
    mastheadStories: slots('masthead', 'masthead', h.mastheadStories),
    topNews: slots('top-news', 'top', h.topNews),
    lead,
    carousel: slots('carousel', 'carousel', h.carousel),
    supporting: {
      withImage: slots('supporting', 'support-img', h.supporting.withImage),
      textOnly: slots('supporting', 'support-text', h.supporting.textOnly),
    },
    spotlight: { large: slots('spotlight', 'spot-large', h.spotlight.large), small: slots('spotlight', 'spot-small', h.spotlight.small) },
    columns: h.categoryColumns.map((c) => ({ ...c, articles: slots('columns', `col-${c.titleKey}`, c.ids) })),
    feature: h.feature.map((ids, i) => slots('feature', `feature-${i + 1}`, ids)),
    editorsPick: slots('editors-pick', 'pick', h.editorsPick),
    slowReads: slots('editors-pick', 'slow', h.slowReads),
    multimedia: slots('multimedia', 'video', h.multimedia),
    missed: {
      lead: slots('missed', 'missed-lead', [h.missed.lead])[0],
      beside: slots('missed', 'missed-beside', h.missed.beside),
      imageRow: slots('missed', 'missed-img', h.missed.imageRow),
      textRow: slots('missed', 'missed-text', h.missed.textRow),
    },
  };
}

export const getContent = cache(async (locale: Locale) => {
  const data = await loadDataset();
  await expireAt(data.nextGoLive);
  const list = data[locale];
  const byId = new Map(list.map((a) => [a.id, a]));
  const english = new Map(data.en.map((a) => [a.id, a]));
  const latest = sortByDate(list);

  return {
    articles: list,
    /** Active breaking-news stories in this language, newest first. */
    breaking: latest.filter((a) => a.breaking && a.locale === (locale === 'bn' ? 'bn' : undefined)).slice(0, 3),
    home: buildHome(data.home, locale, list),
    /** Stories by id, skipping any that are unpublished or deleted. */
    pick: (ids: readonly string[]) => ids.flatMap((id) => byId.get(id) ?? []),
    latest: (limit = latest.length) => latest.slice(0, limit),
    byCategory: (category: string, subcategory?: string) =>
      latest.filter((a) => a.category === category && (!subcategory || a.subcategory === subcategory)),
    byAuthor: (authorSlug: string) => latest.filter((a) => a.authorId === authorSlug),
    /** Case-insensitive keyword search across headline, prefix, summary and section names. */
    search: ({ q, division, district }: SearchFilters) => {
      const terms = (q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      return latest.filter((article) => {
        const source = english.get(article.id) ?? article;
        // Region filter values are the English names; demo stories carry them in the bundle.
        const region = bundledById.get(article.id)?.region ?? source.region;
        if (division && region?.division !== division) return false;
        if (district && region?.district !== district) return false;
        if (!terms.length) return Boolean(division || district);
        const haystack = [source.headline, article.headline, source.prefix, article.prefix, source.summary, article.summary, sectionLabel(article), article.category, region?.district, region?.division, article.region?.district, article.region?.division]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return terms.every((t) => haystack.includes(t));
      });
    },
  };
});
