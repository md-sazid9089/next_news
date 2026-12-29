import { authors } from '@/data/authors';
import { localizeAuthor } from '@/i18n/content';
import { authorNameProblem, cleanAuthorName, findAuthor, newAuthorId, otherNameProblem, type AuthorOption } from '@/lib/authorNames';
import type {
  ActivityAction,
  AddedAuthor,
  AdminArticle,
  ArticleQuery,
  ArticleStatus,
  Lang,
} from '../types';
import { attentionIssues, hashString, headlineOf, needsAttention, overallStatus } from '../utils';
import type { MockDatabase } from './seed';
import { AdminServiceError, type AdminContentService } from './contract';

const clone = <T,>(value: T): T => structuredClone(value);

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

/** Applies newsroom rules to a loaded database snapshot. The caller persists any changes. */
export function createAdminService(db: MockDatabase): Omit<AdminContentService, 'uploadMedia' | 'listRevisions' | 'listNotifications'> {
  const database = () => db;
  const latency = async <T,>(...[result]: [() => T, { read: boolean }?]): Promise<T> => result();
  const addedOption = (a: AddedAuthor): AuthorOption => ({ id: a.slug, name: a.name, ...(a.otherName ? { otherName: a.otherName } : {}), added: true });
  const authorOptions = (): AuthorOption[] => [
    ...authors.map((a) => ({ id: a.slug, name: a.name, otherName: localizeAuthor(a, 'bn').name })),
    ...database().authors.map(addedOption),
  ];
  function log(action: ActivityAction, target: string, detail: string, targetId?: string, lang?: Lang) {
    db.activity.unshift({ id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString(), action, target, targetId, lang, detail });
  }

  return {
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

  setVersionStatus: (id, lang, status, scheduledFor, expectedUpdatedAt, note) => latency(() => {
    const article = database().articles.find((a) => a.id === id);
    const v = article?.versions[lang];
    if (!article || !v) throw new AdminServiceError('That article version no longer exists.', 'not-found');
    if (expectedUpdatedAt !== undefined && v.updatedAt !== expectedUpdatedAt) {
      throw new AdminServiceError('This version was edited after you opened it. Reload and review the latest text before continuing.', 'conflict');
    }
    if (status === 'changes_requested') {
      const feedback = typeof note === 'string' ? note.trim() : '';
      if (!feedback || feedback.length > 2000) throw new AdminServiceError('Tell the writer what to change (up to 2,000 characters).', 'validation');
      v.reviewNote = feedback;
    } else if (status === 'published' || status === 'scheduled') {
      delete v.reviewNote;
    }
    if (status === 'scheduled' && (!scheduledFor || new Date(scheduledFor).getTime() <= Date.now())) {
      throw new AdminServiceError('Scheduled time must be in the future.', 'validation');
    }
    if ((status === 'published' || status === 'scheduled') && !v.headline.trim()) throw new AdminServiceError('Add a headline before publishing.', 'validation');
    const now = new Date().toISOString();
    v.status = status;
    v.scheduledFor = status === 'scheduled' ? scheduledFor : undefined;
    v.publishedAt = status === 'published' ? now : v.publishedAt;
    // Only content edits move `v.updatedAt` (see the server), so a status change never invalidates a reviewer's copy.
    article.updatedAt = now;
    const action: ActivityAction = status === 'published' ? 'published' : status === 'scheduled' ? 'scheduled' : 'updated';
    const DETAIL: Record<ArticleStatus, string> = {
      draft: 'Moved back to draft', ready: 'Submitted for review', changes_requested: 'Changes requested', scheduled: 'Scheduled', published: 'Published', archived: 'Archived',
    };
    log(action, v.headline, DETAIL[status], id, lang);
    return clone(article);
  }, { read: false }),

  setBreaking: (id, active, expiresAt) => latency(() => {
    const article = database().articles.find((a) => a.id === id);
    if (!article) throw new AdminServiceError('That article no longer exists.', 'not-found');
    if (active) {
      if (!Object.values(article.versions).some((v) => v?.status === 'published')) {
        throw new AdminServiceError('Publish the story before showing it as breaking news.', 'validation');
      }
      if (expiresAt !== undefined) {
        const end = Date.parse(expiresAt);
        if (Number.isNaN(end) || end <= Date.now() || end > Date.now() + 7 * 86_400_000) throw new AdminServiceError('Choose an end time within the next 7 days.', 'validation');
      }
      article.breaking = { active: true, activatedAt: new Date().toISOString(), ...(expiresAt ? { expiresAt: new Date(expiresAt).toISOString() } : {}) };
    } else {
      article.breaking = { ...(article.breaking ?? {}), active: false, requested: false };
    }
    article.updatedAt = new Date().toISOString();
    log('updated', headlineOf(article), active ? `Breaking news on${expiresAt ? ` until ${expiresAt}` : ''}` : 'Breaking news removed', id);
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

  updateMedia: (asset) => latency(() => {
    const store = database().media;
    const index = store.findIndex((m) => m.id === asset.id);
    if (index === -1) throw new AdminServiceError('Media item not found.', 'not-found');
    store[index] = clone(asset);
    // Cards crop featured images around the focal point, so keep articles that use this image in step.
    for (const article of database().articles) {
      if (article.image?.mediaId !== asset.id) continue;
      if (asset.focal) article.image.focal = { ...asset.focal };
      else delete article.image.focal;
    }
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

  // Real figures come from first-party tracking (src/analytics); without a database there is nothing to report.
  getAnalytics: (rangeDays) => latency(() => ({
    rangeDays,
    pageViews: 0,
    uniqueVisitors: 0,
    sessions: 0,
    avgEngagedSeconds: 0,
    bounceRate: 0,
    daily: Array.from({ length: rangeDays }, (_, i) => ({ date: new Date(Date.now() + 6 * 3_600_000 - (rangeDays - 1 - i) * 86_400_000).toISOString().slice(0, 10), views: 0, visitors: 0 })),
    popular: [],
    sections: [],
    languages: { en: 0, bn: 0 },
    devices: { desktop: 0, mobile: 0, tablet: 0 },
    referrers: [],
    referrerHosts: [],
    ads: [],
    trackingSince: null,
  })),

  getSettings: () => latency(() => clone(database().settings), { read: false }),

  saveSettings: (settings) => latency(() => {
    if (!settings.siteName.trim()) throw new AdminServiceError('Site name is required.', 'validation');
    if (!/^https:\/\//.test(settings.canonicalBase)) throw new AdminServiceError('Canonical base URL must start with https://', 'validation');
    database().settings = clone(settings);
    log('settings', 'Site settings', 'Settings saved');
    return clone(settings);
  }, { read: false }),

  listActivity: (limit = 50) => latency(() => clone(database().activity.slice(0, limit))),

  listAuthors: () => latency(() => authorOptions(), { read: false }),

  createAuthor: (raw) => latency(() => {
    const problem = authorNameProblem(raw);
    if (problem) throw new AdminServiceError(problem, 'validation');
    const name = cleanAuthorName(raw);
    const list = authorOptions();
    const existing = findAuthor(list, name);
    if (existing) throw new AdminServiceError(`${existing.name} is already in the author list.`, 'conflict');
    const slug = newAuthorId(name, new Set(list.map((a) => a.id)), Math.random().toString(36).slice(2, 10));
    database().authors.push({ slug, name, createdAt: new Date().toISOString() });
    log('taxonomy', name, 'Author added');
    return { id: slug, name, added: true };
  }, { read: false }),

  setAuthorOtherName: (id, raw) => latency(() => {
    const author = database().authors.find((a) => a.slug === id);
    if (!author) throw new AdminServiceError('Only authors added in the newsroom can be changed.', 'not-found');
    const problem = otherNameProblem(author.name, raw);
    if (problem) throw new AdminServiceError(problem, 'validation');
    const otherName = cleanAuthorName(raw);
    const clash = findAuthor(authorOptions().filter((a) => a.id !== id), otherName);
    if (clash) throw new AdminServiceError(`${otherName} is already the name of another author (${clash.name}).`, 'conflict');
    author.otherName = otherName;
    log('taxonomy', author.name, `Author also written ${otherName}`);
    return addedOption(author);
  }, { read: false }),
  };
}
