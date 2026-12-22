import type { MetadataRoute } from 'next';
import { brand } from '@/config/brand';
import { categories } from '@/data/categories';
import { staticPages } from '@/data/staticPages';
import type { Locale } from '@/i18n/config';
import { articleHref, categoryHref } from '@/lib/articles';
import { getContent } from '@/lib/content';

/** Refreshed on every newsroom publish (see the content API); scheduled go-lives expire it on time. */
export const revalidate = 3600;

const url = (path: string, locale: Locale) => `${brand.siteUrl}${locale === 'bn' ? (path === '/' ? '/bn' : `/bn${path}`) : path === '/' ? '' : path}`;
const both = (path: string) => ({ languages: { en: url(path, 'en'), bn: url(path, 'bn') } });

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [en, bn] = await Promise.all([getContent('en'), getContent('bn')]);
  const newest = en.articles[0]?.publishedAt;
  const pages = [
    '/',
    ...categories.flatMap((c) => [categoryHref(c.slug), ...c.subcategories.map((s) => categoryHref(c.slug, s.slug))]),
    ...staticPages.filter((p) => !p.placeholder).map((p) => `/${p.slug}`),
  ];
  const entries: MetadataRoute.Sitemap = pages.flatMap((path) =>
    (['en', 'bn'] as const).map((locale) => ({ url: url(path, locale), lastModified: path === '/' ? newest : undefined, alternates: both(path) })),
  );
  const bnIds = new Set(bn.articles.map((a) => a.id));
  const enIds = new Set(en.articles.map((a) => a.id));
  for (const [locale, list, otherIds] of [['en', en.articles, bnIds], ['bn', bn.articles, enIds]] as const) {
    for (const article of list) {
      const path = articleHref(article);
      entries.push({
        url: url(path, locale),
        lastModified: article.updatedAt ?? article.publishedAt,
        alternates: otherIds.has(article.id) ? both(path) : undefined,
      });
    }
  }
  return entries;
}
