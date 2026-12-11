/** Pure article helpers, safe to import from client components. Content loading lives in `content.ts`. */
import { getCategory, getSubcategory } from '@/data/categories';
import type { Article } from '@/types/article';

/** Canonical article URL, mirroring the reference site's `/{section}/{sub}/news/{slug}` shape. LocaleLink adds /bn when needed. */
export function articleHref(article: Article): string {
  return article.subcategory
    ? `/${article.category}/${article.subcategory}/news/${article.slug}`
    : `/${article.category}/news/${article.slug}`;
}

export function categoryHref(category: string, subcategory?: string): string {
  return subcategory ? `/${category}/${subcategory}` : `/${category}`;
}

/** Label shown after the timestamp in metadata rows. */
export function sectionLabel(article: Article): string {
  if (article.sectionLabel) return article.sectionLabel;
  if (article.subcategory) {
    return getSubcategory(article.category, article.subcategory)?.name ?? article.subcategory;
  }
  return getCategory(article.category)?.name ?? article.category;
}

export function sortByDate(list: Article[]): Article[] {
  return [...list].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
