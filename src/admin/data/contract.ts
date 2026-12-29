import type {
  ActivityEntry,
  AdPlacement,
  AdminArticle,
  AdminCategory,
  AdminTag,
  AnalyticsSummary,
  ArticleQuery,
  ArticleStatus,
  ArticleVersion,
  Campaign,
  HomepageConfig,
  Lang,
  MediaAsset,
  MediaKind,
  Paginated,
  SiteSettings,
} from '../types';
import type { AuthorOption } from '@/lib/authorNames';
import type { attentionIssues } from '../utils';

/** Uploads are stored in Postgres and sent through a serverless function, which caps request bodies at 4.5 MB. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/**
 * Newsroom content service. Every UI module talks to this interface only, so the
 * browser implements it over HTTP; the server runs the rules in `logic.ts`.
 */
export interface AdminContentService {
  getDashboard(): Promise<DashboardData>;
  listArticles(query: ArticleQuery): Promise<Paginated<AdminArticle>>;
  getArticle(id: string): Promise<AdminArticle | null>;
  saveArticle(article: AdminArticle, note: string): Promise<AdminArticle>;
  /**
   * `expectedUpdatedAt` is the version's `updatedAt` as the reviewer saw it: if the text changed since, the call is
   * refused, so an editor always publishes exactly what they reviewed. `note` is the editor's feedback for
   * `changes_requested`.
   */
  setVersionStatus(id: string, lang: Lang, status: ArticleStatus, scheduledFor?: string, expectedUpdatedAt?: string, note?: string): Promise<AdminArticle>;
  /** Earlier texts of an article, newest first. Restoring loads one into the editor as an unsaved change. */
  listRevisions(id: string): Promise<ArticleRevision[]>;
  /** Editors: turn the breaking-news banner on (optionally until `expiresAt`) or off immediately. */
  setBreaking(id: string, active: boolean, expiresAt?: string): Promise<AdminArticle>;
  /** Review notifications for the signed-in staff member, newest first. */
  listNotifications(): Promise<NewsroomNotification[]>;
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
  listAuthors(): Promise<AuthorOption[]>;
  /** Super Admins: adds a name to the author list. It is a credit only, never a sign-in account. */
  createAuthor(name: string): Promise<AuthorOption>;
  /** Super Admins: sets how an added author's name is written on the other language site. */
  setAuthorOtherName(id: string, otherName: string): Promise<AuthorOption>;
}

export interface ArticleRevision {
  key: string;
  articleId: string;
  lang: Lang;
  /** When this text was replaced. */
  at: string;
  /** Who replaced it (staff id), when known. */
  by: string | null;
  version: ArticleVersion;
}

export interface NewsroomNotification {
  id: string;
  at: string;
  articleId: string;
  lang: Lang;
  headline: string;
  kind: 'submitted' | 'changes_requested' | 'published' | 'breaking_requested';
  message: string;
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
  constructor(message: string, readonly code: 'network' | 'validation' | 'conflict' | 'not-found' | 'session-expired' | 'forbidden') {
    super(message);
    this.name = 'AdminServiceError';
  }
}
