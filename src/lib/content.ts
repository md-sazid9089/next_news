/**
 * Public content source (server only). Reads published articles and the published
 * homepage layout from the database, or the bundled demo data when none is set up.
 */
import { cache } from 'react';
import { applySchedule, findRows, recordsStamp, sharedDoc } from '@/cms/store';
import { sanitizeHtml } from '@/cms/sanitize';
import { readerBodyHtml } from '@/lib/bodyHtml';
import { hasDatabase } from '@/cms/client';
import type { AddedAuthor, AdminArticle, HomepageConfig, Lang } from '@/admin/types';
import { articles as bundled } from '@/data/articles';
import { homepage as bundledHome } from '@/data/homepage';
import { banglaSectionLabel, localizeArticle, localizeAuthor, localizeImage, localizeRegion, prefixBn } from '@/i18n/content';
import type { Locale } from '@/i18n/config';
import { sectionLabel, sortByDate } from '@/lib/articles';
import { expireAt } from '@/lib/pageTtl';
import { getAuthor } from '@/data/authors';
import { authorInitials, authorNameIn } from '@/lib/authorNames';
import type { Article, Author } from '@/types/article';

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
  /** Authors added in the newsroom, by id. */
  addedAuthors: ReadonlyMap<string, AddedAuthor>;
  /** When the next scheduled version goes live (ms since epoch), if any. */
  nextGoLive?: number;
}

/** Newsroom records keep only editable fields; layout extras for demo stories come from the bundle. */
const bundledById = new Map(bundled.map((a) => [a.id, a]));

function toArticle(record: AdminArticle, lang: Lang, slug: string, addedAuthors: Dataset['addedAuthors']): Article | null {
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
  const added = addedAuthors.get(record.authorId);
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
    authorName: added && authorNameIn(added, lang),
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
  const [rows, home, authorRows] = await Promise.all([findRows('article'), sharedDoc<HomepageConfig>('homepage-live'), findRows('author')]);
  const addedAuthors = new Map(authorRows.map((r) => r.data as AddedAuthor).map((a) => [a.slug, a]));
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
    const english = toArticle(record, 'en', slug, addedAuthors);
    if (english) en.push(english);
    // No English stand-in on the Bangla site: a story without a published Bangla version shows a clear notice instead.
    const bangla = toArticle(record, 'bn', slug, addedAuthors);
    if (bangla) bn.push(bangla);
  }
  return { en: withRelated(sortByDate(en)), bn: withRelated(sortByDate(bn)), home, addedAuthors, nextGoLive };
}

/** The stories as readers see them, kept while no record has changed and no scheduled moment has passed. */
let derived: { stamp: string; data: Promise<Dataset> } | null = null;

async function loadDataset(): Promise<Dataset> {
  if (!hasDatabase()) return { en: bundled, bn: bundled.map((a) => localizeArticle(a, 'bn')), home: null, addedAuthors: new Map() };
  // The stamp is read from the database on every render, so a write on any instance is seen at once; only cleaning and
  // sorting the same stories again is skipped.
  const stamp = await recordsStamp();
  const known = derived;
  if (known?.stamp === stamp) {
    const data = await known.data;
    if (!data.nextGoLive || Date.now() < data.nextGoLive) return data;
  }
  if (derived === known) {
    const entry = { stamp, data: loadFromDatabase() };
    derived = entry;
    entry.data.catch(() => { if (derived === entry) derived = null; });
    return entry.data;
  }
  return derived?.stamp === stamp ? derived.data : loadFromDatabase();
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
    /** A built-in author in this language, or one added in the newsroom (a name only, no role or biography). */
    author: (slug: string): Author | undefined => {
      const builtIn = getAuthor(slug);
      if (builtIn) return localizeAuthor(builtIn, locale);
      const added = data.addedAuthors.get(slug);
      const name = added && authorNameIn(added, locale);
      return name ? { slug, name, role: '', bio: '', initials: authorInitials(name) } : undefined;
    },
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
