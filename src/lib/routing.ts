import { categories, getCategory } from '@/data/categories';
import { getStaticPage, staticPages, type StaticPage } from '@/data/staticPages';
import type { Article } from '@/types/article';
import type { Category } from '@/types/category';

export type ResolvedRoute =
  | { kind: 'category'; category: Category; subcategory?: string }
  | { kind: 'article'; article: Article }
  | { kind: 'static'; page: StaticPage }
  | { kind: 'not-found' };

/**
 * Resolves catch-all segments:
 *   /{category}                      -> section page
 *   /{category}/{sub}                -> subsection page
 *   /{category}[/{sub}]/news/{slug}  -> article
 *   /{static-page}                   -> information page
 */
export function resolveRoute(segments: string[], articles: Article[]): ResolvedRoute {
  const [first, second] = segments;
  if (!first) return { kind: 'not-found' };

  if (segments.length >= 3 && segments[segments.length - 2] === 'news') {
    const slug = segments[segments.length - 1]!;
    const article = articles.find((a) => a.slug === slug && a.category === first);
    if (article && (segments.length === 3 || article.subcategory === second)) return { kind: 'article', article };
    return { kind: 'not-found' };
  }

  const category = getCategory(first);
  if (category && segments.length === 1) return { kind: 'category', category };
  if (category && second && segments.length === 2 && category.subcategories.some((s) => s.slug === second)) {
    return { kind: 'category', category, subcategory: second };
  }

  const page = segments.length === 1 ? getStaticPage(first) : undefined;
  if (page) return { kind: 'static', page };
  return { kind: 'not-found' };
}

/** Routes that never change between deploys. */
export function fixedRouteSegments(): string[][] {
  return [
    ...categories.map((c) => [c.slug]),
    ...categories.flatMap((c) => c.subcategories.map((s) => [c.slug, s.slug])),
    ...staticPages.map((p) => [p.slug]),
  ];
}
