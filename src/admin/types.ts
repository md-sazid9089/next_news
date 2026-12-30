import type { ArticleType } from '@/types/article';

/** Content languages managed by the newsroom. */
export type Lang = 'en' | 'bn';
export const LANGS: readonly Lang[] = ['en', 'bn'];
export const LANG_LABEL: Record<Lang, string> = { en: 'English', bn: 'Bangla' };

/** Single-admin phase. Kept as a union so roles can be added without touching call sites. */
export type AdminRole = 'super-admin';

/** `ready` is shown as "In Review": a journalist has submitted it and an editor decides. */
export type ArticleStatus = 'draft' | 'ready' | 'changes_requested' | 'scheduled' | 'published' | 'archived';
export const ARTICLE_STATUSES: readonly ArticleStatus[] = ['draft', 'ready', 'changes_requested', 'scheduled', 'published', 'archived'];

export interface ArticleSeo {
  metaTitle: string;
  metaDescription: string;
  slug: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  noIndex: boolean;
}

/** One language edition of an article. Each language is published independently. */
export interface ArticleVersion {
  headline: string;
  excerpt: string;
  /** Rich text stored as sanitized HTML. */
  body: string;
  status: ArticleStatus;
  scheduledFor?: string;
  publishedAt?: string;
  /** Set by the server when the content of this version changes; used to publish exactly the reviewed text. */
  updatedAt: string;
  seo: ArticleSeo;
  /** The editor's latest feedback when changes were requested. */
  reviewNote?: string;
}

/** A point or box on the stored image, as fractions (0–1) of its width and height. */
export interface FocalPoint { x: number; y: number }
export interface CropBox { x: number; y: number; w: number; h: number }

export interface FeaturedImage {
  mediaId?: string;
  src: string;
  /** English alt text and caption; the Bangla page uses altBn / captionBn when they are filled in. */
  alt: string;
  caption: string;
  altBn?: string;
  captionBn?: string;
  credit: string;
  /** Copied from the Media Library when the image is chosen; keeps the subject in view on cropped cards. */
  focal?: FocalPoint;
}

/** An author added in the newsroom. The built-in ones live in `src/data/authors.ts`. */
export interface AddedAuthor {
  slug: string;
  name: string;
  /** The name in the other script; see `authorNameIn`. */
  otherName?: string;
  createdAt: string;
}

export interface AdminArticle {
  id: string;
  type: ArticleType;
  category: string;
  subcategory?: string;
  tags: string[];
  authorId: string;
  prefix?: string;
  image: FeaturedImage | null;
  versions: Partial<Record<Lang, ArticleVersion>>;
  createdAt: string;
  updatedAt: string;
  /** "site" = mirrors a story live on the public demo site; "newsroom" = created in the admin. */
  origin: 'site' | 'newsroom';
  /** Staff account that created the story (set by the server, never by the browser). */
  ownerId?: string;
  /** Staff accounts an editor assigned to the story; they may edit it as a journalist. */
  assignees?: string[];
  /** Breaking-news banner. Anyone may request it; only editors activate, expire or remove it (server-enforced). */
  breaking?: BreakingState;
}

export interface BreakingState {
  requested?: boolean;
  requestedBy?: string | null;
  active?: boolean;
  activatedAt?: string;
  /** Optional automatic end of the banner. */
  expiresAt?: string;
}

export type AttentionCode = 'missing-image' | 'missing-alt' | 'missing-translation' | 'missing-seo' | 'schedule-passed' | 'missing-excerpt';

export interface AttentionIssue {
  code: AttentionCode;
  label: string;
  lang?: Lang;
}

export interface ArticleQuery {
  search?: string;
  category?: string;
  lang?: Lang | 'all';
  status?: ArticleStatus | 'attention' | 'all';
  page?: number;
  pageSize?: number;
  sort?: 'updated' | 'headline';
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export type MediaKind = 'image' | 'video' | 'gallery';

export interface MediaAsset {
  id: string;
  kind: MediaKind;
  title: string;
  src: string;
  thumb: string;
  alt: string;
  caption: string;
  altBn?: string;
  captionBn?: string;
  credit: string;
  /** Where the subject is; cards and social previews crop around it. */
  focal?: FocalPoint;
  /** Optional crop applied to every size served (Cloudinary images only). */
  crop?: CropBox;
  width: number;
  height: number;
  sizeKb: number;
  format: string;
  duration?: string;
  photoCount?: number;
  uploadedAt: string;
  usedIn: string[];
}

export interface AdminSubcategory {
  slug: string;
  name: string;
  nameBn: string;
}

export interface AdminCategory {
  slug: string;
  name: string;
  nameBn: string;
  description: string;
  inMainNav: boolean;
  subcategories: AdminSubcategory[];
}

export interface AdminTag {
  slug: string;
  name: string;
  nameBn: string;
}

export interface AdPlacement {
  id: string;
  name: string;
  location: string;
  size: string;
  device: 'all' | 'desktop' | 'mobile';
}

export type CampaignStatus = 'active' | 'scheduled' | 'expired' | 'paused';

export interface Campaign {
  id: string;
  name: string;
  advertiser: string;
  placementId: string;
  creativeSrc: string;
  /** Campaign strip only: separate artwork for phones. */
  creativeSrcMobile?: string;
  youtubeUrl?: string;
  /** Direct MP4 address; a video campaign has either this or a YouTube address. */
  videoUrl?: string;
  advertiserBn?: string;
  cta?: string;
  ctaBn?: string;
  plays?: number;
  pauses?: number;
  completions?: number;
  videoErrors?: number;
  href: string;
  startsAt: string;
  endsAt: string;
  sponsored: boolean;
  paused: boolean;
  impressions: number;
  clicks: number;
}

export interface HomepageSlot {
  id: string;
  label: string;
  /** "lead" and "secondary" slots drive the most prominent placements. */
  role: 'lead' | 'secondary' | 'standard';
  articleId: string | null;
}

export interface HomepageSection {
  id: string;
  name: string;
  description: string;
  kind: 'stories' | 'module';
  enabled: Record<Lang, boolean>;
  devices: { desktop: boolean; mobile: boolean };
  slots: HomepageSlot[];
}

export interface HomepageConfig {
  desktopOrder: string[];
  mobileOrder: string[];
  sections: Record<string, HomepageSection>;
  updatedAt: string;
  publishedAt: string;
}

export interface SiteSettings {
  pages?: import('@/lib/websitePages').WebsitePages;
  siteName: string;
  tagline: string;
  canonicalBase: string;
  titleTemplate: string;
  defaultOgImage: string;
  twitterHandle: string;
  facebookUrl: string;
  /** Public X profile; empty hides it. Older settings without it use the brand default. */
  xUrl?: string;
  /** Public contact address shown to readers (never used for sign-in or recovery). */
  contactEmail?: string;
  timezone: string;
  defaultLanguage: Lang;
  articlesPerPage: number;
  allowIndexing: boolean;
  showDemoDisclaimer: boolean;
  seo: Record<Lang, { title: string; description: string; keywords: string; ogLocale: string }>;
}

export type ActivityAction =
  | 'created' | 'updated' | 'published' | 'scheduled' | 'unpublished' | 'deleted'
  | 'translated' | 'homepage' | 'media' | 'settings' | 'ads' | 'taxonomy';

export interface ActivityEntry {
  id: string;
  at: string;
  action: ActivityAction;
  target: string;
  targetId?: string;
  lang?: Lang;
  detail: string;
}

export interface AnalyticsSummary {
  rangeDays: number;
  pageViews: number;
  uniqueVisitors: number;
  /** Visits: page views from one browser with no gap over 30 minutes. */
  sessions: number;
  /** Total engaged (visible, active) time divided by sessions. */
  avgEngagedSeconds: number;
  bounceRate: number;
  daily: { date: string; views: number; visitors: number }[];
  popular: { articleId: string; headline: string; category: string; views: number; engagedSeconds: number }[];
  sections: { category: string; name: string; views: number; share: number }[];
  languages: Record<Lang, number>;
  devices: { desktop: number; mobile: number; tablet: number };
  /** Share of sessions by how the first page was reached. */
  referrers: { source: string; share: number }[];
  referrerHosts: { host: string; views: number }[];
  ads: { campaignId: string; name: string; impressions: number; clicks: number; ctr: number }[];
  /** First Bangladesh day with any recorded traffic; null before tracking has recorded anything. */
  trackingSince: string | null;
}
