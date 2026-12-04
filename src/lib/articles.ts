import { articles } from '@/data/articles';
import { getCategory, getSubcategory } from '@/data/categories';
import type { Article } from '@/types/article';

const byId = new Map(articles.map((a) => [a.id, a]));

export function getArticleById(id: string): Article {
  const article = byId.get(id);
  if (!article) throw new Error(`Unknown article id: ${id}`);
  return article;
}

export function getArticles(ids: readonly string[]): Article[] {
  return ids.map(getArticleById);
}

export function getArticleBySlug(slug: string): Article | undefined {
  return articles.find((a) => a.slug === slug);
}

/** Canonical article URL, mirroring the reference site's `/{section}/{sub}/news/{slug}` shape. */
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
  if (article.subcategory) {
    return getSubcategory(article.category, article.subcategory)?.name ?? article.subcategory;
  }
  return getCategory(article.category)?.name ?? article.category;
}

export function sortByDate(list: Article[]): Article[] {
  return [...list].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function getByCategory(category: string, subcategory?: string): Article[] {
  return sortByDate(
    articles.filter(
      (a) => a.category === category && (!subcategory || a.subcategory === subcategory),
    ),
  );
}

export function getByAuthor(authorSlug: string): Article[] {
  return sortByDate(articles.filter((a) => a.authorId === authorSlug));
}

export function getLatest(limit = articles.length): Article[] {
  return sortByDate(articles).slice(0, limit);
}

export interface SearchFilters {
  q?: string;
  division?: string;
  district?: string;
}

/** Case-insensitive keyword search across headline, prefix, summary and section names. */
export function searchArticles({ q, division, district }: SearchFilters): Article[] {
  const terms = (q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return sortByDate(
    articles.filter((a) => {
      if (division && a.region?.division !== division) return false;
      if (district && a.region?.district !== district) return false;
      if (!terms.length) return Boolean(division || district);
      const haystack = [a.headline, a.prefix, a.summary, sectionLabel(a), a.category, a.region?.district, a.region?.division]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return terms.every((t) => haystack.includes(t));
    }),
  );
}
