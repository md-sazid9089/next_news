import type {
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
  constructor(message: string, readonly code: 'network' | 'validation' | 'conflict' | 'not-found' | 'session-expired' | 'forbidden') {
    super(message);
    this.name = 'AdminServiceError';
  }
}
