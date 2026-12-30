import type { Lang } from '@/admin/types';

export type EditionStatus = 'draft' | 'scheduled' | 'published' | 'withdrawn';

/** A story as it stood when the page was laid out. Published editions keep this copy, so old papers never change. */
export interface PaperStory {
  id: string;
  section: string;
  headline: string;
  excerpt: string;
  paragraphs: string[];
  image?: { src: string; position?: string };
  /** Path of the story on the site, without a language prefix. */
  href: string;
}

export interface Rect { x: number; y: number; w: number; h: number }

/** Lines are stored as the offsets at which each one ends, so the text itself is kept only once. */
export interface TextBlock { x: number; y: number; w: number; size: number; lh: number; breaks: number[] }

export interface PlacedStory extends Rect {
  id: string;
  ruleLeft?: boolean;
  ruleTop?: boolean;
  headline: TextBlock;
  image?: Rect;
  deck?: TextBlock;
  body: {
    x: number; y: number; colW: number; gap: number; size: number; lh: number;
    /** Lines in each column. */
    cols: number[];
    /** Per paragraph; a negative offset marks a line that is too loose to justify. */
    breaks: number[][];
    /** The text continues on the website. */
    more?: { x: number; y: number };
  };
}

/** One page on a 1000 × 1500 sheet. */
export interface PageLayout { stories: PlacedStory[] }

export interface PageCheck { level: 'blocker' | 'notice'; text: string }

export interface EditionData {
  pages: PageLayout[];
  stories: Record<string, PaperStory>;
}

export interface EditionSummary { id: string; date: string; lang: Lang; status: EditionStatus; stories: number; revision: number; publishAt?: string }

/** What the edition builder works with. */
export interface EditionView extends EditionData {
  id: string;
  date: string;
  lang: Lang;
  status: EditionStatus;
  version: number;
  revision: number;
  publishAt?: string;
  publishedAt?: string;
  /** Live for readers now. */
  live: boolean;
  /** Published, but the pages have been changed since. */
  changed: boolean;
  ids: string[][];
  reviewed: boolean[];
  checks: PageCheck[][];
}

export interface Candidate { id: string; headline: string; section: string; image?: string; publishedAt: string; match: boolean }
