import { editionUsesImage } from '@/epaper/public';
import { validPages } from '@/lib/websitePages';
import { isVideo, validDestination, videoSource } from '@/lib/videoAds';
import { randomUUID } from 'node:crypto';
import { AdminServiceError, MAX_UPLOAD_BYTES, type AdminContentService, type ArticleRevision, type NewsroomNotification } from '@/admin/data/contract';
import { createAdminService } from '@/admin/data/logic';
import type { AdminArticle, AdminCategory, AdminTag, ArticleVersion, Campaign, CropBox, FocalPoint, HomepageConfig, Lang, MediaAsset, SiteSettings } from '@/admin/types';
import { ARTICLE_STATUSES, LANGS } from '@/admin/types';
import { JOURNALIST_STATUSES, can, journalistMayEdit, methodAllowed, ownsArticle, type Role } from '@/staff/rbac';
import { getCms, txReq, withWriteLock } from './client';
import { sanitizeHtml } from './sanitize';
import { findRows, forgetCache, loadDatabase, persist, snapshot, writeRow } from './store';
import { publicChange } from './publicView';
import { cloudinaryConfig, destroy } from '@/lib/cloudinary';
import { analyticsReport, campaignTotals, toSummary } from '@/analytics/server';
import { hasDatabase } from './client';
import { isEmail, isFacebookUrl, isXUrl, withContactDefaults } from '@/config/contact';

type Method = Exclude<keyof AdminContentService, 'uploadMedia'>;
type ServiceMethod = Exclude<Method, 'listRevisions' | 'listNotifications'>;

const METHODS: Record<Method, 'read' | 'write'> = {
  getDashboard: 'read', listArticles: 'read', getArticle: 'read', saveArticle: 'write', setVersionStatus: 'write', deleteArticle: 'write',
  listQueue: 'read', listMedia: 'read', updateMedia: 'write', deleteMedia: 'write', listCategories: 'read', saveCategory: 'write',
  deleteCategory: 'write', listTags: 'read', saveTag: 'write', deleteTag: 'write', listPlacements: 'read', listCampaigns: 'read',
  saveCampaign: 'write', deleteCampaign: 'write', getHomepage: 'read', saveHomepage: 'write', getAnalytics: 'read', getSettings: 'read',
  saveSettings: 'write', listActivity: 'read', listAuthors: 'read', createAuthor: 'write', setAuthorOtherName: 'write', listRevisions: 'read', listNotifications: 'read', setBreaking: 'write',
};

export function isMethod(value: unknown): value is Method {
  return typeof value === 'string' && Object.hasOwn(METHODS, value);
}

export const isWrite = (method: Method) => METHODS[method] === 'write';

const invalid = (what: string) => new AdminServiceError(`That ${what} is not valid.`, 'validation');
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
/** Site-relative paths only: images go through next/image, which rejects unknown hosts. */
const LOCAL_SRC = /^\/(?![/\\])[\w./-]{1,300}$/;
const LINK = /^(https:\/\/[^\s"'<>]{1,500}|\/(?![/\\])[^\s"'<>]{0,300})$/;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 5000): v is string => typeof v === 'string' && v.length <= max;
const optStr = (v: unknown, max = 5000) => v === undefined || str(v, max);
const fraction = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const round = (n: number) => Math.round(n * 1000) / 1000;
/** A focal point as fractions of the image; anything malformed is dropped rather than stored. */
export function cleanFocal(v: unknown): FocalPoint | undefined {
  return isObject(v) && fraction(v.x) && fraction(v.y) ? { x: round(v.x), y: round(v.y) } : undefined;
}
/** A crop box as fractions; it must stay inside the image and keep at least 5% of each side. */
export function cleanCrop(v: unknown): CropBox | undefined {
  if (!isObject(v) || !fraction(v.x) || !fraction(v.y) || !fraction(v.w) || !fraction(v.h)) return undefined;
  if (v.w < 0.05 || v.h < 0.05 || v.x + v.w > 1.0005 || v.y + v.h > 1.0005) return undefined;
  if (v.x === 0 && v.y === 0 && v.w === 1 && v.h === 1) return undefined;
  return { x: round(v.x), y: round(v.y), w: round(Math.min(v.w, 1 - v.x)), h: round(Math.min(v.h, 1 - v.y)) };
}
const isDate = (v: unknown) => v === undefined || (str(v, 40) && !Number.isNaN(Date.parse(v)));

/** Never trust the browser: check the shape and rebuild every body before it is stored. */
function cleanArticle(input: unknown): AdminArticle {
  if (!isObject(input) || !str(input.id) || !ID.test(input.id) || !isObject(input.versions)) throw invalid('article');
  const article = structuredClone(input) as unknown as AdminArticle;
  if (!str(article.category, 80) || !optStr(article.subcategory, 80) || !str(article.authorId, 80) || !optStr(article.prefix, 80)) throw invalid('article');
  if (!Array.isArray(article.tags) || !article.tags.every((t) => str(t, 80))) throw invalid('article');
  if (article.image !== null) {
    const image = article.image;
    if (!isObject(image) || !str(image.src) || !LOCAL_SRC.test(image.src) || !str(image.alt, 500) || !str(image.caption, 1000) || !str(image.credit, 200)
      || !optStr(image.altBn, 500) || !optStr(image.captionBn, 1000) || !optStr(image.mediaId, 80)) {
      throw new AdminServiceError('Choose the featured image from the Media Library.', 'validation');
    }
    // Rebuilt field by field, so nothing else the browser sends is stored.
    article.image = {
      ...(image.mediaId ? { mediaId: image.mediaId } : {}),
      src: image.src, alt: image.alt, caption: image.caption, credit: image.credit,
      ...(image.altBn ? { altBn: image.altBn } : {}),
      ...(image.captionBn ? { captionBn: image.captionBn } : {}),
      ...(cleanFocal(image.focal) ? { focal: cleanFocal(image.focal)! } : {}),
    };
  }
  for (const [lang, version] of Object.entries(article.versions)) {
    if (!(LANGS as readonly string[]).includes(lang) || !isObject(version)) throw invalid('article');
    if (!str(version.headline, 300) || !str(version.excerpt, 2000) || !str(version.body, 200_000) || !ARTICLE_STATUSES.includes(version.status)) throw invalid('article');
    if (!isDate(version.scheduledFor) || !isDate(version.publishedAt) || !isObject(version.seo)) throw invalid('article');
    if (version.seo.slug && (!str(version.seo.slug, 80) || !SLUG.test(version.seo.slug))) {
      throw new AdminServiceError('A URL slug may only use lowercase letters, numbers and hyphens.', 'validation');
    }
    // Every SEO field is stored as a string (or boolean), so the newsroom never meets a missing one.
    const seo = version.seo as unknown as Record<string, unknown>;
    for (const key of ['metaTitle', 'metaDescription', 'slug', 'canonicalUrl', 'ogTitle', 'ogDescription'] as const) {
      if (seo[key] === undefined) seo[key] = '';
      else if (!optStr(seo[key], 2000)) throw invalid('article');
    }
    seo.noIndex = seo.noIndex === true;
    version.body = sanitizeHtml(version.body);
  }
  return article;
}

function checkArgs(method: ServiceMethod, args: unknown[]): unknown[] {
  const [first, second] = args;
  switch (method) {
    case 'saveArticle':
      return [cleanArticle(first), str(second, 200) ? second : ''];
    case 'updateMedia': {
      const m = first as MediaAsset;
      if (!isObject(m) || !str(m.id, 80) || !str(m.title, 200) || !str(m.alt, 500) || !str(m.caption, 1000) || !str(m.credit, 200)
        || !optStr(m.altBn, 500) || !optStr(m.captionBn, 1000)) throw invalid('media item');
      if ((m.focal !== undefined && !cleanFocal(m.focal)) || (m.crop !== undefined && !cleanCrop(m.crop) && !(isObject(m.crop) && m.crop.w === 1 && m.crop.h === 1))) {
        throw new AdminServiceError('The crop or focal point is outside the image.', 'validation');
      }
      return [m];
    }
    case 'saveCategory': {
      const c = first as AdminCategory;
      if (!isObject(c) || !str(c.slug, 80) || !SLUG.test(c.slug) || !str(c.name, 100) || !str(c.nameBn, 100) || !str(c.description, 500) || !Array.isArray(c.subcategories)) throw invalid('category');
      if (!c.subcategories.every((s) => isObject(s) && str(s.slug, 80) && SLUG.test(s.slug) && str(s.name, 100) && str(s.nameBn, 100))) throw invalid('category');
      return [c, optStr(second, 80) ? second : undefined];
    }
    case 'saveTag': {
      const t = first as AdminTag;
      if (!isObject(t) || !str(t.slug, 80) || !SLUG.test(t.slug) || !str(t.name, 100) || !str(t.nameBn, 100)) throw invalid('tag');
      return [t, optStr(second, 80) ? second : undefined];
    }
    case 'saveCampaign': {
      const c = first as Campaign;
      if (!isObject(c) || !str(c.id, 80) || !ID.test(c.id) || !str(c.name, 200) || !str(c.advertiser, 200) || !str(c.placementId, 80) || !isDate(c.startsAt) || !isDate(c.endsAt)) throw invalid('campaign');
      if (isVideo(c.placementId)) {
        const video = videoSource(c);
        const fallback = c.creativeSrc || '';
        if (!video || !str(c.href) || !validDestination(c.href) || typeof c.paused !== 'boolean' || typeof c.sponsored !== 'boolean' ||
            ![c.cta, c.ctaBn].every((v) => v === undefined || str(v, 48)) || (c.advertiserBn !== undefined && !str(c.advertiserBn, 200))) {
          throw new AdminServiceError('Check the video link, advertiser and call to action.', 'validation');
        }
        if (fallback ? !str(fallback) || !LOCAL_SRC.test(fallback) : video.kind === 'mp4') {
          throw new AdminServiceError('Choose or upload a fallback image for the video.', 'validation');
        }
        return [{
          ...c, creativeSrc: fallback,
          youtubeUrl: video.kind === 'youtube' ? 'https://www.youtube.com/watch?v=' + video.id : undefined,
          videoUrl: video.kind === 'mp4' ? video.url : undefined,
        }];
      }
      if (!str(c.creativeSrc) || !LOCAL_SRC.test(c.creativeSrc) || !str(c.href) || !LINK.test(c.href)) throw new AdminServiceError('Use a site path or an https:// link.', 'validation');
      if (c.creativeSrcMobile && (!str(c.creativeSrcMobile) || !LOCAL_SRC.test(c.creativeSrcMobile))) throw new AdminServiceError('Choose or upload the phone artwork again.', 'validation');
      return [{ ...c, creativeSrcMobile: (c.placementId === 'home-campaign' && c.creativeSrcMobile) || undefined }];
    }
    case 'saveHomepage': {
      const h = first as HomepageConfig;
      if (!isObject(h) || !Array.isArray(h.desktopOrder) || !Array.isArray(h.mobileOrder) || !isObject(h.sections)) throw invalid('homepage layout');
      for (const section of Object.values(h.sections)) {
        if (!isObject(section) || !Array.isArray(section.slots) || !section.slots.every((s) => isObject(s) && (s.articleId === null || (str(s.articleId, 80) && ID.test(s.articleId))))) throw invalid('homepage layout');
      }
      return [h, second === true];
    }
    case 'saveSettings': {
      const s = first as SiteSettings;
      if (!isObject(s) || !str(s.siteName, 200) || !str(s.canonicalBase, 300) || !isObject(s.seo)) throw invalid('settings');
      if (!/^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(s.canonicalBase)) throw new AdminServiceError('Canonical base URL must be an https:// origin.', 'validation');
      if (s.pages !== undefined && !validPages(s.pages)) throw invalid('website pages');
      if (!str(s.facebookUrl, 300) || (s.facebookUrl && !isFacebookUrl(s.facebookUrl))) throw new AdminServiceError('Use a full https://www.facebook.com/… page link, or leave it empty.', 'validation');
      if (!optStr(s.xUrl, 300) || (s.xUrl && !isXUrl(s.xUrl))) throw new AdminServiceError('Use a full https://x.com/… profile link, or leave it empty.', 'validation');
      if (!optStr(s.contactEmail, 254) || (s.contactEmail && !isEmail(s.contactEmail))) throw new AdminServiceError('Enter a valid public contact email, or leave it empty.', 'validation');
      return [s];
    }
    case 'createAuthor':
      if (!str(first, 500)) throw invalid('author name');
      return [first];
    case 'setAuthorOtherName':
      if (!str(first, 80) || !SLUG.test(first) || !str(second, 500)) throw invalid('author name');
      return [first, second];
    case 'setBreaking':
      if (typeof first !== 'string' || !ID.test(first) || typeof second !== 'boolean' || (args[2] !== undefined && !isDate(args[2]))) throw invalid('request');
      return [first, second, args[2]];
    default:
      return args.map((a) => (a !== undefined && !(['string', 'number', 'boolean'].includes(typeof a)) && !isObject(a) ? undefined : a));
  }
}

/** Media keeps its stored file location; only descriptive fields are editable. */
function lockMediaFields(db: Awaited<ReturnType<typeof loadDatabase>>, incoming: MediaAsset): MediaAsset {
  const current = db.media.find((m) => m.id === incoming.id);
  if (!current) throw new AdminServiceError('Media item not found.', 'not-found');
  const next: MediaAsset = { ...current, title: incoming.title, alt: incoming.alt, caption: incoming.caption, credit: incoming.credit };
  next.altBn = incoming.altBn || undefined;
  next.captionBn = incoming.captionBn || undefined;
  next.focal = cleanFocal(incoming.focal);
  // Cropping changes what Cloudinary serves, so only Cloudinary images can be cropped.
  next.crop = (current as { cloud?: unknown }).cloud ? cleanCrop(incoming.crop) : undefined;
  for (const key of ['altBn', 'captionBn', 'focal', 'crop'] as const) if (next[key] === undefined) delete next[key];
  return next;
}

/** Who is calling: the role decides which methods run; the user id decides article ownership. */
export interface NewsroomActor {
  role: Role;
  /** Staff account id; null for the legacy shared-key session (treated as a Super Admin without an identity). */
  userId: string | null;
}

const forbidden = () => new AdminServiceError('Your role does not allow that action.', 'forbidden');
const UUID = /^[0-9a-f-]{36}$/;

/**
 * Ownership rules. Journalists only see and edit their own or assigned stories, only while every version is a draft or
 * ready for review, and can only set those two statuses. Owner and assignees are always taken from the stored article or
 * the caller's identity, never from the browser; only editors and above may change assignees.
 */
function enforceArticleRules(db: Awaited<ReturnType<typeof loadDatabase>>, method: ServiceMethod, input: unknown[], actor: NewsroomActor): unknown[] {
  const journalist = !can(actor.role, 'article.write-any');
  if (method === 'saveArticle') {
    const incoming = input[0] as AdminArticle;
    const stored = db.articles.find((a) => a.id === incoming.id);
    if (journalist) {
      if (!actor.userId) throw forbidden();
      if (stored && !journalistMayEdit(actor.userId, stored)) throw forbidden();
      for (const [lang, v] of Object.entries(incoming.versions)) {
        if (!v) continue;
        // A story sent back keeps "Changes Requested" while the writer works on it; anything else must be draft or review.
        const keepsReturnedStatus = v.status === 'changes_requested' && stored?.versions[lang as Lang]?.status === 'changes_requested';
        if (!keepsReturnedStatus && !(JOURNALIST_STATUSES as readonly string[]).includes(v.status)) {
          throw new AdminServiceError('Journalists can save drafts or submit them for review; an editor publishes.', 'forbidden');
        }
      }
    }
    // Breaking news: a save may only raise or withdraw the request; activation is setBreaking's job (editors only).
    const wantsBreaking = Boolean((incoming.breaking as { requested?: unknown } | undefined)?.requested === true);
    const current = stored?.breaking ?? {};
    const next = { ...current, requested: wantsBreaking && !current.active, requestedBy: wantsBreaking ? (current.requested ? current.requestedBy : actor.userId) : null };
    if (!next.requested) { delete next.requestedBy; }
    incoming.breaking = next.requested || current.active || current.activatedAt ? next : undefined;
    if (!incoming.breaking) delete incoming.breaking;
    // Editor feedback is only ever set through setVersionStatus, never by a save from the browser.
    for (const [lang, v] of Object.entries(incoming.versions)) {
      if (!v) continue;
      const note = stored?.versions[lang as Lang]?.reviewNote;
      if (note) v.reviewNote = note;
      else delete v.reviewNote;
    }
    incoming.ownerId = stored ? stored.ownerId : (actor.userId ?? undefined);
    if (!incoming.ownerId) delete incoming.ownerId;
    const requested = Array.isArray(incoming.assignees) ? incoming.assignees.filter((a): a is string => typeof a === 'string' && UUID.test(a)).slice(0, 20) : [];
    incoming.assignees = can(actor.role, 'article.assign') ? requested : (stored?.assignees ?? []);
    return [incoming, input[1]];
  }
  if (method === 'setVersionStatus' && journalist) {
    const stored = db.articles.find((a) => a.id === input[0]);
    if (!actor.userId || !stored || !journalistMayEdit(actor.userId, stored)) throw forbidden();
    if (!(JOURNALIST_STATUSES as readonly string[]).includes(String(input[2]))) {
      throw new AdminServiceError('Journalists can mark a story ready for review; an editor publishes or schedules it.', 'forbidden');
    }
  }
  return input;
}

/** Filled in by a write: whether anything readers can see changed, so the caller knows to expire public pages. */
export interface WriteEffects {
  publicChange: boolean;
}

async function run(method: ServiceMethod, input: unknown[], actor: NewsroomActor, effects?: WriteEffects): Promise<unknown> {
  const db = await loadDatabase();
  const before = snapshot(db);
  const restricted = !can(actor.role, 'article.write-any');
  if (restricted && !isWrite(method)) {
    // Reads only: journalists see their own and assigned stories. (Never filtered before a write, which would look like deletions.)
    db.articles = db.articles.filter((a) => actor.userId !== null && ownsArticle(actor.userId, a));
  }
  const service = createAdminService(db);
  if (method === 'getAnalytics' && hasDatabase()) return toSummary(await analyticsReport(Number(input[0])), db);
  if (method === 'listCampaigns' && hasDatabase()) {
    const totals = await campaignTotals().catch(() => new Map<string, Pick<Campaign, 'impressions' | 'clicks'>>());
    return db.campaigns.map((c) => ({ ...c, impressions: 0, clicks: 0, plays: 0, pauses: 0, completions: 0, videoErrors: 0, ...totals.get(c.id) }));
  }
  if (method === 'saveArticle') {
    const incoming = input[0] as AdminArticle;
    const stored = db.articles.find((a) => a.id === incoming.id);
    if (stored && stored.updatedAt !== incoming.updatedAt) {
      throw new AdminServiceError('Someone else saved this article after you opened it. Reload to see their changes, then edit again.', 'conflict');
    }
  }
  input = enforceArticleRules(db, method, input, actor);
  const revisions = method === 'saveArticle' ? stampVersions(db, input[0] as AdminArticle, actor) : [];
  if (method === 'updateMedia') input = [lockMediaFields(db, input[0] as MediaAsset)];
  if (method === 'deleteMedia') {
    assertUnused(db, String(input[0]));
    if ((await editionUsesImage(`/img/${input[0]}/`, false)) || (await editionUsesImage(`/media/${input[0]}.`, false))) {
      throw new AdminServiceError('This image is printed in an e-paper edition, so it is kept.', 'conflict');
    }
  }
  const result = await (service[method] as (...a: unknown[]) => Promise<unknown>)(...input);
  if (method === 'getSettings' && result) return withContactDefaults(result as SiteSettings);
  if (method === 'getDashboard' && restricted && result && typeof result === 'object') {
    return { ...(result as Record<string, unknown>), activity: [] };
  }
  if (!isWrite(method)) return result;
  await persist(before, db);
  // Readers see the published homepage layout only, so a layout draft changes nothing for them.
  if (effects) effects.publicChange = publicChange(before, snapshot(db)) || (method === 'saveHomepage' && input[1] === true);
  for (const revision of revisions) await writeRow(revision.key, 'revision', revision, -Date.now());
  if (method === 'saveArticle') await notifyBreakingRequest(before, input[0] as AdminArticle, actor);
  if (method === 'setVersionStatus') await notifyStatus(db, input, actor);
  // The public site reads the last *published* layout, so drafts stay private.
  if (method === 'saveHomepage' && input[1] === true) await writeRow('doc:homepage-live', 'doc', result as HomepageConfig);
  if (method === 'deleteMedia') {
    const cms = await getCms();
    await cms.delete({ collection: 'media-files', where: { key: { equals: String(input[0]) } }, depth: 0, ...txReq() });
    const removed = before.get(`media:${String(input[0])}`);
    const cloud = removed ? (JSON.parse(removed) as { cloud?: { publicId: string } }).cloud : undefined;
    const cfg = cloud ? cloudinaryConfig() : null;
    if (cloud && cfg) {
      // Inside the write transaction: if Cloudinary refuses, the record stays and the delete can simply be retried.
      // "not found" counts as done, so a retry after a half-finished attempt succeeds.
      await destroy(cfg, cloud.publicId);
    }
  }
  return result;
}

/** No deleting an image that any article (draft or live, either language) still uses. */
function assertUnused(db: Awaited<ReturnType<typeof loadDatabase>>, id: string) {
  const markers = [`/img/${id}/`, `/media/${id}.`];
  const users = db.articles.filter((a) =>
    a.image?.mediaId === id ||
    markers.some((m) => a.image?.src.startsWith(m) || Object.values(a.versions).some((v) => v?.body.includes(m))),
  );
  if (users.length) {
    throw new AdminServiceError(`This image is used in ${users.length} article(s). Replace it there before deleting it.`, 'conflict');
  }
  const ads = db.campaigns.filter((c) => markers.some((m) => c.creativeSrc.startsWith(m) || c.creativeSrcMobile?.startsWith(m)));
  if (ads.length) throw new AdminServiceError(`This image is the creative of ${ads.length} campaign(s). Change it there before deleting it.`, 'conflict');
}

const CONTENT_FIELDS = ['headline', 'excerpt', 'body', 'seo'] as const;
const sameContent = (a: ArticleVersion, b: ArticleVersion) => CONTENT_FIELDS.every((f) => JSON.stringify(a[f]) === JSON.stringify(b[f]));

/**
 * The server owns each version's `updatedAt`: it moves only when that version's text changes. A reviewer passes the value
 * they saw to setVersionStatus, so a later edit can never be published unreviewed. The replaced text is kept as a revision.
 */
function stampVersions(db: Awaited<ReturnType<typeof loadDatabase>>, incoming: AdminArticle, actor: NewsroomActor): ArticleRevision[] {
  const stored = db.articles.find((a) => a.id === incoming.id);
  const now = new Date().toISOString();
  const revisions: ArticleRevision[] = [];
  for (const [lang, version] of Object.entries(incoming.versions) as [Lang, ArticleVersion | undefined][]) {
    if (!version) continue;
    const previous = stored?.versions[lang];
    if (previous && sameContent(previous, version)) {
      version.updatedAt = previous.updatedAt;
      continue;
    }
    version.updatedAt = now;
    if (previous) {
      revisions.push({ key: `revision:${incoming.id}:${lang}:${Date.now()}-${randomUUID().slice(0, 8)}`, articleId: incoming.id, lang, at: now, by: actor.userId, version: structuredClone(previous) });
    }
  }
  return revisions;
}

async function notifyStatus(db: Awaited<ReturnType<typeof loadDatabase>>, input: unknown[], actor: NewsroomActor) {
  const [id, lang, status] = input as [string, Lang, string];
  const article = db.articles.find((a) => a.id === id);
  const headline = article?.versions[lang]?.headline ?? 'Untitled';
  const base = { id: `n-${Date.now()}-${randomUUID().slice(0, 8)}`, at: new Date().toISOString(), articleId: id, lang, headline };
  let row: (NewsroomNotification & { toRole?: 'EDITOR'; toUser?: string; from: string | null }) | null = null;
  if (status === 'ready') row = { ...base, kind: 'submitted', message: 'Submitted for review', toRole: 'EDITOR', from: actor.userId };
  else if (status === 'changes_requested' && article?.ownerId) row = { ...base, kind: 'changes_requested', message: 'Changes requested', toUser: article.ownerId, from: actor.userId };
  else if (status === 'published' && article?.ownerId && article.ownerId !== actor.userId) row = { ...base, kind: 'published', message: 'Published', toUser: article.ownerId, from: actor.userId };
  if (row) await writeRow(`notification:${row.id}`, 'notification', row, -Date.now());
}

async function notifyBreakingRequest(before: Map<string, string>, saved: AdminArticle, actor: NewsroomActor) {
  const previous = before.get(`article:${saved.id}`);
  const wasRequested = previous ? Boolean((JSON.parse(previous) as AdminArticle).breaking?.requested) : false;
  if (!saved.breaking?.requested || wasRequested) return;
  const lang: Lang = saved.versions.en ? 'en' : 'bn';
  const id = `n-${Date.now()}-${randomUUID().slice(0, 8)}`;
  await writeRow(`notification:${id}`, 'notification', {
    id, at: new Date().toISOString(), articleId: saved.id, lang, headline: saved.versions[lang]?.headline ?? 'Untitled',
    kind: 'breaking_requested', message: 'Breaking-news priority requested', toRole: 'EDITOR', from: actor.userId,
  }, -Date.now());
}

async function listRevisions(id: unknown, actor: NewsroomActor): Promise<ArticleRevision[]> {
  if (typeof id !== 'string' || !ID.test(id)) throw invalid('article');
  if (!can(actor.role, 'article.write-any')) {
    const db = await loadDatabase();
    const stored = db.articles.find((a) => a.id === id);
    if (!stored || !actor.userId || !ownsArticle(actor.userId, stored)) throw forbidden();
  }
  const cms = await getCms();
  const result = await cms.find({ collection: 'records', where: { and: [{ kind: { equals: 'revision' } }, { key: { contains: `revision:${id}:` } }] }, sort: 'position', depth: 0, limit: 50, ...txReq() });
  return (result.docs as unknown as { data: ArticleRevision }[]).map((d) => d.data).filter((r) => r.articleId === id);
}

async function listNotifications(actor: NewsroomActor): Promise<NewsroomNotification[]> {
  const rows = (await findRows('notification', 100)).map((r) => r.data as NewsroomNotification & { toRole?: string; toUser?: string; from?: string | null });
  const editor = can(actor.role, 'article.publish');
  return rows
    .filter((n) => n.from !== actor.userId || actor.userId === null)
    .filter((n) => (n.toUser && n.toUser === actor.userId) || (n.toRole === 'EDITOR' && editor))
    .slice(0, 30)
    .map(({ id, at, articleId, lang, headline, kind, message }) => ({ id, at, articleId, lang, headline, kind, message }));
}

export async function runNewsroom(method: Method, args: unknown[], actor: NewsroomActor, effects?: WriteEffects): Promise<unknown> {
  if (!methodAllowed(actor.role, method)) throw forbidden();
  if (method === 'listRevisions') return listRevisions(args[0], actor);
  if (method === 'listNotifications') return listNotifications(actor);
  const input = checkArgs(method, args);
  const m = method as ServiceMethod;
  if (!isWrite(m)) return run(m, input, actor);
  const result = await withWriteLock(() => run(m, input, actor, effects));
  // Committed: anything read while the transaction was open is out of date.
  forgetCache();
  return result;
}

const FILE_TYPES: Record<string, { ext: string; kind: 'image' | 'video'; matches: (b: Buffer) => boolean }> = {
  'image/jpeg': { ext: 'jpg', kind: 'image', matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': { ext: 'png', kind: 'image', matches: (b) => b.subarray(0, 4).toString('hex') === '89504e47' },
  'image/gif': { ext: 'gif', kind: 'image', matches: (b) => b.subarray(0, 4).toString() === 'GIF8' },
  'image/webp': { ext: 'webp', kind: 'image', matches: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
  'video/mp4': { ext: 'mp4', kind: 'video', matches: (b) => b.subarray(4, 8).toString() === 'ftyp' },
  'video/webm': { ext: 'webm', kind: 'video', matches: (b) => b.subarray(0, 4).toString('hex') === '1a45dfa3' },
};

export async function uploadMedia(file: File): Promise<MediaAsset> {
  if (file.size > MAX_UPLOAD_BYTES) throw new AdminServiceError('Files must be smaller than 4 MB.', 'validation');
  const type = FILE_TYPES[file.type];
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!type || !type.matches(bytes)) throw new AdminServiceError('Upload a JPEG, PNG, GIF, WebP, MP4 or WebM file.', 'validation');

  let width = 0;
  let height = 0;
  if (type.kind === 'image') {
    const { default: sharp } = await import('sharp');
    try {
      ({ width = 0, height = 0 } = await sharp(bytes).metadata());
    } catch {
      throw new AdminServiceError('That image could not be read.', 'validation');
    }
  }

  const id = `up-${randomUUID()}`;
  const src = `/media/${id}.${type.ext}`;
  const now = new Date().toISOString();
  const title = file.name.replace(/[^\w .()-]/g, '_').slice(0, 120) || 'upload';
  const asset: MediaAsset = {
    id, kind: type.kind, title, src, thumb: type.kind === 'image' ? src : '/branding/header-banner-poster.webp', alt: '', caption: '', credit: '',
    width, height, sizeKb: Math.max(1, Math.round(file.size / 1024)), format: type.ext.toUpperCase(), uploadedAt: now, usedIn: [],
  };
  await withWriteLock(async () => {
    const cms = await getCms();
    await cms.create({ collection: 'media-files', data: { key: id, mime: file.type, content: bytes.toString('base64') }, depth: 0, ...txReq() });
    await writeRow(`media:${id}`, 'media', asset, -Date.now());
    await writeRow(`activity:act-${Date.now()}`, 'activity', { id: `act-${Date.now()}`, at: now, action: 'media', target: title, detail: 'Uploaded' }, -Date.now());
  });
  return asset;
}
