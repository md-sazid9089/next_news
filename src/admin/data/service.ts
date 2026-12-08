import { articles as publicArticles } from '@/data/articles';
import { authors } from '@/data/authors';
import type {
  ActivityAction,
  ActivityEntry,
  AdPlacement,
  AdminArticle,
  AdminCategory,
  AdminTag,
  AnalyticsSummary,
  ArticleQuery,
  ArticleStatus,
  Campaign,
  HomepageConfig,
  Lang,
  MediaAsset,
  MediaKind,
  Paginated,
  SiteSettings,
} from '../types';
import { attentionIssues, hashString, headlineOf, needsAttention, overallStatus, primaryVersion, stripHtml } from '../utils';
import { createSeed, type MockDatabase } from './seed';

/**
 * Newsroom content service. Every UI module talks to this interface only, so the
 * mock below can be replaced by an HTTP client with the same signatures.
 */
export interface AdminContentService {
  getDashboard(): Promise<DashboardData>;
  listArticles(query: ArticleQuery): Promise<Paginated<AdminArticle>>;
  getArticle(id: string): Promise<AdminArticle | null>;
  saveArticle(article: AdminArticle, note: string): Promise<AdminArticle>;
  setVersionStatus(id: string, lang: Lang, status: ArticleStatus, scheduledFor?: string): Promise<AdminArticle>;
  deleteArticle(id: string): Promise<void>;
  listQueue(): Promise<AdminArticle[]>;
  listMedia(filter: { kind?: MediaKind | 'all'; search?: string }): Promise<MediaAsset[]>;
  uploadMedia(file: File): Promise<MediaAsset>;
  updateMedia(asset: MediaAsset): Promise<MediaAsset>;
  deleteMedia(id: string): Promise<void>;
  listCategories(): Promise<AdminCategory[]>;
  saveCategory(category: AdminCategory, originalSlug?: string): Promise<AdminCategory>;
  deleteCategory(slug: string): Promise<void>;
  listTags(): Promise<(AdminTag & { count: number })[]>;
  saveTag(tag: AdminTag, originalSlug?: string): Promise<AdminTag>;
  deleteTag(slug: string): Promise<void>;
  listPlacements(): Promise<AdPlacement[]>;
  listCampaigns(): Promise<Campaign[]>;
  saveCampaign(campaign: Campaign): Promise<Campaign>;
  deleteCampaign(id: string): Promise<void>;
  getHomepage(): Promise<HomepageConfig>;
  saveHomepage(config: HomepageConfig, publish: boolean): Promise<HomepageConfig>;
  getAnalytics(rangeDays: number): Promise<AnalyticsSummary>;
  getSettings(): Promise<SiteSettings>;
  saveSettings(settings: SiteSettings): Promise<SiteSettings>;
  listActivity(limit?: number): Promise<ActivityEntry[]>;
  listAuthors(): Promise<{ id: string; name: string }[]>;
}

export interface DashboardData {
  totals: { all: number; published: number; drafts: number; ready: number; scheduled: number; attention: number };
  languages: Record<Lang, { published: number; missing: number }>;
  attention: { article: AdminArticle; issues: ReturnType<typeof attentionIssues> }[];
  upcoming: AdminArticle[];
  activity: ActivityEntry[];
  /** Publications per day for the last 7 days, oldest first. */
  publishing: { date: string; en: number; bn: number }[];
}

export class AdminServiceError extends Error {
  constructor(message: string, readonly code: 'network' | 'validation' | 'conflict' | 'not-found' | 'session-expired') {
    super(message);
    this.name = 'AdminServiceError';
  }
}

const clone = <T,>(value: T): T => structuredClone(value);

let db: MockDatabase | null = null;
const database = () => (db ??= createSeed());

/** QA hooks: `?simulate=error|empty|slow` exercises error, empty and loading states. */
function simulation(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('simulate');
}

async function latency<T>(result: () => T, { read = true } = {}): Promise<T> {
  const mode = simulation();
  await new Promise((r) => setTimeout(r, mode === 'slow' ? 2500 : 180 + Math.random() * 220));
  if (mode === 'error') throw new AdminServiceError('The newsroom service did not respond. Check your connection and try again.', 'network');
  if (mode === 'empty' && read) {
    const value = result();
    if (Array.isArray(value)) return [] as T;
    if (value && typeof value === 'object' && 'items' in value) return { ...value, items: [], total: 0, pages: 1 } as T;
    return value;
  }
  return result();
}

function log(action: ActivityAction, target: string, detail: string, targetId?: string, lang?: Lang) {
  database().activity.unshift({ id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString(), action, target, targetId, lang, detail });
}

function matches(article: AdminArticle, q: ArticleQuery, now: number): boolean {
  if (q.category && q.category !== 'all' && article.category !== q.category) return false;
  if (q.lang && q.lang !== 'all' && !article.versions[q.lang]) return false;
  if (q.status && q.status !== 'all') {
    if (q.status === 'attention') {
      if (!needsAttention(article, now)) return false;
    } else if (q.lang && q.lang !== 'all') {
      if (article.versions[q.lang]?.status !== q.status) return false;
    } else if (!Object.values(article.versions).some((v) => v!.status === q.status)) return false;
  }
  if (q.search) {
    const needle = q.search.toLowerCase();
    const hay = [article.id, ...Object.values(article.versions).flatMap((v) => [v!.headline, v!.excerpt]), ...article.tags].join(' ').toLowerCase();
    if (!hay.includes(needle)) return false;
  }
  return true;
}

function validateArticle(a: AdminArticle) {
  const langs = Object.keys(a.versions) as Lang[];
  if (!langs.length) throw new AdminServiceError('An article needs at least one language version.', 'validation');
  for (const lang of langs) {
    const v = a.versions[lang]!;
    if (!v.headline.trim()) throw new AdminServiceError(`${lang === 'en' ? 'English' : 'Bangla'} headline is required.`, 'validation');
    if (v.status === 'scheduled' && (!v.scheduledFor || new Date(v.scheduledFor).getTime() <= Date.now())) {
      throw new AdminServiceError('Scheduled time must be in the future.', 'validation');
    }
  }
}

export const mockAdminService: AdminContentService = {
  getDashboard: () => latency(() => {
    const now = Date.now();
    const all = database().articles;
    const versions = all.flatMap((a) => Object.values(a.versions));
    const count = (s: ArticleStatus) => versions.filter((v) => v!.status === s).length;
    const attention = all.filter((a) => needsAttention(a, now)).map((article) => ({ article: clone(article), issues: attentionIssues(article, now) }));
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now - (6 - i) * 86_400_000);
      return d.toISOString().slice(0, 10);
    });
    const perDay = (lang: Lang, day: string) => all.filter((a) => a.versions[lang]?.publishedAt?.slice(0, 10) === day).length;
    const seedBias = (day: string, lang: Lang) => (hashString(day + lang) % (lang === 'en' ? 9 : 6)) + (lang === 'en' ? 6 : 3);
    return {
      totals: {
        all: all.length,
        published: count('published'),
        drafts: count('draft'),
        ready: count('ready'),
        scheduled: count('scheduled'),
        attention: attention.length,
      },
      languages: {
        en: { published: all.filter((a) => a.versions.en?.status === 'published').length, missing: all.filter((a) => !a.versions.en).length },
        bn: { published: all.filter((a) => a.versions.bn?.status === 'published').length, missing: all.filter((a) => !a.versions.bn).length },
      },
      attention: attention.slice(0, 6),
      upcoming: clone(all.filter((a) => Object.values(a.versions).some((v) => v!.status === 'scheduled'))),
      activity: clone(database().activity.slice(0, 8)),
      publishing: days.map((date) => ({ date, en: perDay('en', date) + seedBias(date, 'en'), bn: perDay('bn', date) + seedBias(date, 'bn') })),
    };
  }),

  listArticles: (query) => latency(() => {
    const now = Date.now();
    const pageSize = query.pageSize ?? 12;
    const filtered = database().articles.filter((a) => matches(a, query, now));
    if (query.sort === 'headline') filtered.sort((a, b) => headlineOf(a).localeCompare(headlineOf(b)));
    else filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const page = Math.min(Math.max(1, query.page ?? 1), pages);
    return { items: clone(filtered.slice((page - 1) * pageSize, page * pageSize)), total: filtered.length, page, pageSize, pages };
  }),

  getArticle: (id) => latency(() => clone(database().articles.find((a) => a.id === id) ?? null), { read: false }),

  saveArticle: (article, note) => latency(() => {
    validateArticle(article);
    const store = database().articles;
    const now = new Date().toISOString();
    const saved: AdminArticle = { ...clone(article), updatedAt: now };
    const index = store.findIndex((a) => a.id === article.id);
    if (index === -1) {
      saved.createdAt = now;
      store.unshift(saved);
      log('created', headlineOf(saved), note, saved.id);
    } else {
      store[index] = saved;
      log('updated', headlineOf(saved), note, saved.id);
    }
    return clone(saved);
  }, { read: false }),

  setVersionStatus: (id, lang, status, scheduledFor) => latency(() => {
    const article = database().articles.find((a) => a.id === id);
    const v = article?.versions[lang];
    if (!article || !v) throw new AdminServiceError('That article version no longer exists.', 'not-found');
    if (status === 'scheduled' && (!scheduledFor || new Date(scheduledFor).getTime() <= Date.now())) {
      throw new AdminServiceError('Scheduled time must be in the future.', 'validation');
    }
    if ((status === 'published' || status === 'scheduled') && !v.headline.trim()) throw new AdminServiceError('Add a headline before publishing.', 'validation');
    const now = new Date().toISOString();
    v.status = status;
    v.scheduledFor = status === 'scheduled' ? scheduledFor : undefined;
    v.publishedAt = status === 'published' ? now : v.publishedAt;
    v.updatedAt = now;
    article.updatedAt = now;
    const action: ActivityAction = status === 'published' ? 'published' : status === 'scheduled' ? 'scheduled' : 'updated';
    log(action, v.headline, status === 'ready' ? 'Marked ready to publish' : status === 'draft' ? 'Moved back to draft' : status === 'scheduled' ? 'Scheduled' : 'Published', id, lang);
    return clone(article);
  }, { read: false }),

  deleteArticle: (id) => latency(() => {
    const store = database().articles;
    const index = store.findIndex((a) => a.id === id);
    if (index === -1) throw new AdminServiceError('Article was already deleted.', 'not-found');
    const [removed] = store.splice(index, 1);
    log('deleted', headlineOf(removed!), 'Article deleted', id);
  }, { read: false }),

  listQueue: () => latency(() => clone(database().articles.filter((a) => a.origin === 'newsroom' || overallStatus(a) !== 'published' || Object.values(a.versions).some((v) => v!.status !== 'published')))),

  listMedia: ({ kind = 'all', search = '' }) => latency(() => {
    const needle = search.toLowerCase();
    return clone(database().media.filter((m) => (kind === 'all' || m.kind === kind) && (!needle || `${m.title} ${m.alt} ${m.caption} ${m.credit}`.toLowerCase().includes(needle))));
  }),

  uploadMedia: (file) => latency(() => {
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
    if (!isImage && !isVideo) throw new AdminServiceError('Only image and video files can be uploaded.', 'validation');
    const limit = isImage ? 10 : 200;
    if (file.size > limit * 1024 * 1024) throw new AdminServiceError(`${isImage ? 'Images' : 'Videos'} must be smaller than ${limit} MB.`, 'validation');
    const url = URL.createObjectURL(file);
    const asset: MediaAsset = {
      id: `up-${Date.now()}`, kind: isImage ? 'image' : 'video', title: file.name, src: url, thumb: isImage ? url : '/branding/header-banner-poster.webp', alt: '', caption: '', credit: '',
      width: 0, height: 0, sizeKb: Math.max(1, Math.round(file.size / 1024)), format: file.type.split('/')[1]?.toUpperCase() ?? 'FILE', uploadedAt: new Date().toISOString(), usedIn: [],
    };
    database().media.unshift(asset);
    log('media', file.name, 'Uploaded');
    return clone(asset);
  }, { read: false }),

  updateMedia: (asset) => latency(() => {
    const store = database().media;
    const index = store.findIndex((m) => m.id === asset.id);
    if (index === -1) throw new AdminServiceError('Media item not found.', 'not-found');
    store[index] = clone(asset);
    log('media', asset.title, 'Details updated');
    return clone(asset);
  }, { read: false }),

  deleteMedia: (id) => latency(() => {
    const store = database().media;
    const asset = store.find((m) => m.id === id);
    if (!asset) throw new AdminServiceError('Media item not found.', 'not-found');
    if (asset.usedIn.length) throw new AdminServiceError(`“${asset.title}” is used in ${asset.usedIn.length} place(s). Replace it there first.`, 'conflict');
    store.splice(store.indexOf(asset), 1);
    log('media', asset.title, 'Deleted');
  }, { read: false }),

  listCategories: () => latency(() => clone(database().categories)),

  saveCategory: (category, originalSlug) => latency(() => {
    const store = database().categories;
    if (!category.name.trim() || !category.slug.trim()) throw new AdminServiceError('Name and slug are required.', 'validation');
    const clash = store.find((c) => c.slug === category.slug && c.slug !== originalSlug);
    if (clash) throw new AdminServiceError(`Slug “${category.slug}” is already used by ${clash.name}.`, 'conflict');
    const index = store.findIndex((c) => c.slug === (originalSlug ?? category.slug));
    if (index === -1) store.push(clone(category));
    else store[index] = clone(category);
    log('taxonomy', category.name, index === -1 ? 'Category created' : 'Category updated');
    return clone(category);
  }, { read: false }),

  deleteCategory: (slug) => latency(() => {
    const used = database().articles.filter((a) => a.category === slug).length;
    if (used) throw new AdminServiceError(`This category has ${used} article(s). Move them to another category before deleting it.`, 'conflict');
    const store = database().categories;
    const index = store.findIndex((c) => c.slug === slug);
    if (index === -1) throw new AdminServiceError('Category not found.', 'not-found');
    const [removed] = store.splice(index, 1);
    log('taxonomy', removed!.name, 'Category deleted');
  }, { read: false }),

  listTags: () => latency(() => database().tags.map((t) => ({ ...t, count: database().articles.filter((a) => a.tags.includes(t.slug)).length }))),

  saveTag: (tag, originalSlug) => latency(() => {
    const store = database().tags;
    if (!tag.name.trim() || !tag.slug.trim()) throw new AdminServiceError('Tag name and slug are required.', 'validation');
    if (store.some((t) => t.slug === tag.slug && t.slug !== originalSlug)) throw new AdminServiceError(`Tag “${tag.slug}” already exists.`, 'conflict');
    const index = store.findIndex((t) => t.slug === (originalSlug ?? tag.slug));
    if (index === -1) store.push(clone(tag));
    else {
      store[index] = clone(tag);
      if (originalSlug && originalSlug !== tag.slug) for (const a of database().articles) a.tags = a.tags.map((s) => (s === originalSlug ? tag.slug : s));
    }
    log('taxonomy', tag.name, index === -1 ? 'Tag created' : 'Tag updated');
    return clone(tag);
  }, { read: false }),

  deleteTag: (slug) => latency(() => {
    const store = database().tags;
    const index = store.findIndex((t) => t.slug === slug);
    if (index === -1) throw new AdminServiceError('Tag not found.', 'not-found');
    store.splice(index, 1);
    for (const a of database().articles) a.tags = a.tags.filter((s) => s !== slug);
    log('taxonomy', slug, 'Tag deleted');
  }, { read: false }),

  listPlacements: () => latency(() => clone(database().placements)),
  listCampaigns: () => latency(() => clone(database().campaigns)),

  saveCampaign: (campaign) => latency(() => {
    if (!campaign.name.trim() || !campaign.advertiser.trim()) throw new AdminServiceError('Campaign name and advertiser are required.', 'validation');
    if (new Date(campaign.endsAt) <= new Date(campaign.startsAt)) throw new AdminServiceError('End date must be after the start date.', 'validation');
    const store = database().campaigns;
    const index = store.findIndex((c) => c.id === campaign.id);
    if (index === -1) store.unshift(clone(campaign));
    else store[index] = clone(campaign);
    log('ads', campaign.name, index === -1 ? 'Campaign created' : 'Campaign updated');
    return clone(campaign);
  }, { read: false }),

  deleteCampaign: (id) => latency(() => {
    const store = database().campaigns;
    const index = store.findIndex((c) => c.id === id);
    if (index === -1) throw new AdminServiceError('Campaign not found.', 'not-found');
    const [removed] = store.splice(index, 1);
    log('ads', removed!.name, 'Campaign deleted');
  }, { read: false }),

  getHomepage: () => latency(() => clone(database().homepage), { read: false }),

  saveHomepage: (config, publish) => latency(() => {
    const now = new Date().toISOString();
    const next = { ...clone(config), updatedAt: now, publishedAt: publish ? now : database().homepage.publishedAt };
    database().homepage = next;
    log('homepage', 'Homepage', publish ? 'Homepage layout published' : 'Homepage draft saved');
    return clone(next);
  }, { read: false }),

  getAnalytics: (rangeDays) => latency(() => {
    const now = Date.now();
    const daily = Array.from({ length: rangeDays }, (_, i) => {
      const d = new Date(now - (rangeDays - 1 - i) * 86_400_000).toISOString().slice(0, 10);
      const weekday = new Date(d).getUTCDay();
      const base = 42_000 + (hashString(d) % 18_000) - (weekday === 5 ? 9_000 : 0);
      return { date: d, views: base, visitors: Math.round(base * (0.54 + (hashString(`${d}v`) % 8) / 100)) };
    });
    const pageViews = daily.reduce((s, d) => s + d.views, 0);
    const uniqueVisitors = Math.round(daily.reduce((s, d) => s + d.visitors, 0) * 0.72);
    const store = database().articles.filter((a) => a.versions.en?.status === 'published');
    const popular = store
      .map((a) => ({ articleId: a.id, headline: headlineOf(a, 'en'), category: a.category, views: Math.round((hashString(a.id) % 9_000 + 1_500) * rangeDays / 7), engagedSeconds: 35 + (hashString(`${a.id}e`) % 160) }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 10);
    const cats = database().categories;
    const raw = cats.map((c) => ({ category: c.slug, name: c.name, views: Math.round(pageViews * ((hashString(c.slug) % 20) + 4) / 140) }));
    const total = raw.reduce((s, r) => s + r.views, 0);
    return {
      rangeDays,
      pageViews,
      uniqueVisitors,
      avgEngagedSeconds: 74 + (rangeDays % 11),
      bounceRate: 0.41,
      daily,
      popular,
      sections: raw.map((r) => ({ ...r, share: r.views / total })).sort((a, b) => b.views - a.views),
      languages: { en: 0.63, bn: 0.37 },
      devices: { mobile: 0.68, desktop: 0.26, tablet: 0.06 },
      referrers: [
        { source: 'Search', share: 0.38 },
        { source: 'Direct', share: 0.24 },
        { source: 'Facebook', share: 0.21 },
        { source: 'X / Twitter', share: 0.06 },
        { source: 'Other', share: 0.11 },
      ],
    };
  }),

  getSettings: () => latency(() => clone(database().settings), { read: false }),

  saveSettings: (settings) => latency(() => {
    if (!settings.siteName.trim()) throw new AdminServiceError('Site name is required.', 'validation');
    if (!/^https:\/\//.test(settings.canonicalBase)) throw new AdminServiceError('Canonical base URL must start with https://', 'validation');
    database().settings = clone(settings);
    log('settings', 'Site settings', 'Settings saved');
    return clone(settings);
  }, { read: false }),

  listActivity: (limit = 50) => latency(() => clone(database().activity.slice(0, limit))),

  listAuthors: () => latency(() => (authors.some((a) => a.slug === 'desk-report') ? [] : [{ id: 'desk-report', name: 'Desk Report' }]).concat(authors.map((a) => ({ id: a.slug, name: a.name }))), { read: false }),
};

export const adminService: AdminContentService = mockAdminService;

export function blankArticle(lang: Lang): AdminArticle {
  const now = new Date().toISOString();
  return {
    id: `n${Date.now().toString(36)}`,
    type: 'news',
    category: 'news',
    subcategory: undefined,
    tags: [],
    authorId: 'desk-report',
    image: null,
    versions: { [lang]: blankVersion() },
    createdAt: now,
    updatedAt: now,
    origin: 'newsroom',
  };
}

export function blankVersion() {
  return {
    headline: '', excerpt: '', body: '', status: 'draft' as ArticleStatus, updatedAt: new Date().toISOString(),
    seo: { metaTitle: '', metaDescription: '', slug: '', canonicalUrl: '', ogTitle: '', ogDescription: '', noIndex: false },
  };
}

export const publicArticleCount = publicArticles.length;
export { primaryVersion, stripHtml };
