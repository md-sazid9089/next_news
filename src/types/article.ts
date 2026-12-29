import type { Locale } from '@/i18n/config';

export type ArticleType =
  | 'news'
  | 'opinion'
  | 'analysis'
  | 'interview'
  | 'feature'
  | 'video'
  | 'gallery';

export interface ArticleImage {
  src: string;
  alt: string;
  caption?: string;
  /** CSS object-position, used to vary crops of shared demo photographs. */
  position?: string;
}

export interface Region {
  division: string;
  district: string;
}

export interface Article {
  id: string;
  /** Shown in the breaking-news banner (active and not expired). */
  breaking?: boolean;
  slug: string;
  headline: string;
  /** Red editorial prefix such as "Analysis" or "Interview". */
  prefix?: string;
  subtitle?: string;
  summary: string;
  category: string;
  subcategory?: string;
  authorId?: string;
  /** Name, in this copy's language, of an author added in the newsroom; built-in authors are looked up by `authorId`. */
  authorName?: string;
  image: ArticleImage;
  publishedAt: string;
  updatedAt?: string;
  type: ArticleType;
  body: string[];
  /** Sanitised rich text from the newsroom; takes precedence over `body`. */
  bodyHtml?: string;
  featured?: boolean;
  relatedIds: string[];
  region?: Region;
  /** Optional kicker line shown above metadata (e.g. organisation name). */
  byline?: string;
  /** Video duration for multimedia items, e.g. "04:12". */
  duration?: string;
  /** Localized section label used in metadata rows. */
  sectionLabel?: string;
  /** Language of the localized copy; undefined means English. */
  locale?: Locale;
}

export interface Author {
  slug: string;
  name: string;
  role: string;
  bio: string;
  initials: string;
}

export interface Gallery {
  id: string;
  slug: string;
  title: string;
  publishedAt: string;
  cover: ArticleImage;
  photos: ArticleImage[];
  summary: string;
  locale?: Locale;
}

export interface Advertisement {
  id: string;
  src: string;
  alt: string;
  width: number;
  height: number;
  href: string;
  /** Set for newsroom campaigns (Advertisements manager); bundled house ads have none. */
  campaignId?: string;
  sponsored?: boolean;
}
