import { categories, getCategory } from '@/data/categories';
import { getStaticPage, staticPages, type StaticPage } from '@/data/staticPages';
import { isDay } from '@/lib/archive';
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

const LISTINGS = new Set(['search', 'todays-news', 'top-news-center', 'photo']);

/**
 * Whether a path (without its language prefix) has the shape of a public page. Anything else, such as the endless
 * addresses scanners try, can share one not-found page instead of each being rendered and stored. Only an article's
 * slug is left for the page itself to check.
 */
export function isPublicPath(segments: string[]): boolean {
  const [first, second] = segments;
  if (!first) return true;
  if (first === 'archive' && segments.length === 2) return second === 'search' || isDay(second);
  if (first === 'e-paper' && segments.length > 1) return segments.length <= 3 && isDay(second) && /^[1-8]$/.test(segments[2] ?? '1');
  if (segments.length >= 3) return segments.length <= 4 && segments[segments.length - 2] === 'news' && Boolean(getCategory(first));
  if (segments.length === 2) {
    if (first === 'author' || first === 'photo') return true;
    return Boolean(getCategory(first)?.subcategories.some((s) => s.slug === second));
  }
  return LISTINGS.has(first) || Boolean(getCategory(first) ?? getStaticPage(first));
}

/** Routes that never change between deploys. */
export function fixedRouteSegments(): string[][] {
  return [
    ...categories.map((c) => [c.slug]),
    ...categories.flatMap((c) => c.subcategories.map((s) => [c.slug, s.slug])),
    ...staticPages.filter((p) => !p.ownRoute).map((p) => [p.slug]),
  ];
}
