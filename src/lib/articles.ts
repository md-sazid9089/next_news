import { articles } from '@/data/articles';
import { getCategory, getSubcategory } from '@/data/categories';
import { localizeArticle } from '@/i18n/content';
import type { Locale } from '@/i18n/config';
import type { Article } from '@/types/article';

const byId = new Map(articles.map((a) => [a.id, a]));

export function getArticleById(id: string, locale: Locale = 'en'): Article {
  const article = byId.get(id);
  if (!article) throw new Error(`Unknown article id: ${id}`);
  return localizeArticle(article, locale);
}

export function getArticles(ids: readonly string[], locale: Locale = 'en'): Article[] {
  return ids.map((id) => getArticleById(id, locale));
}

export function getArticleBySlug(slug: string, locale: Locale = 'en'): Article | undefined {
  const article = articles.find((a) => a.slug === slug);
  return article ? localizeArticle(article, locale) : undefined;
}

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

export function getByCategory(category: string, subcategory?: string, locale: Locale = 'en'): Article[] {
  return sortByDate(
    articles
      .filter((a) => a.category === category && (!subcategory || a.subcategory === subcategory))
      .map((a) => localizeArticle(a, locale)),
  );
}

export function getByAuthor(authorSlug: string, locale: Locale = 'en'): Article[] {
  return sortByDate(articles.filter((a) => a.authorId === authorSlug).map((a) => localizeArticle(a, locale)));
}

export function getLatest(limit = articles.length, locale: Locale = 'en'): Article[] {
  return sortByDate(articles.map((a) => localizeArticle(a, locale))).slice(0, limit);
}

export interface SearchFilters {
  q?: string;
  division?: string;
  district?: string;
}

/** Case-insensitive keyword search across headline, prefix, summary and section names in the active locale. */
export function searchArticles({ q, division, district }: SearchFilters, locale: Locale = 'en'): Article[] {
  const terms = (q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return sortByDate(
    articles
      .map((article) => ({ article, localized: localizeArticle(article, locale) }))
      .filter(({ article, localized }) => {
        if (division && article.region?.division !== division) return false;
        if (district && article.region?.district !== district) return false;
        if (!terms.length) return Boolean(division || district);
        const haystack = [
          article.headline,
          localized.headline,
          article.prefix,
          localized.prefix,
          article.summary,
          localized.summary,
          sectionLabel(localized),
          article.category,
          article.region?.district,
          article.region?.division,
          localized.region?.district,
          localized.region?.division,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return terms.every((t) => haystack.includes(t));
      })
      .map(({ localized }) => localized),
  );
}
