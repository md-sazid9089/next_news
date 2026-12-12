import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArticlePage } from '@/components/pages/ArticlePage';
import { CategoryPage } from '@/components/pages/CategoryPage';
import { StaticPageView } from '@/components/pages/StaticPageView';
import { hasDatabase } from '@/cms/client';
import { articles as bundled } from '@/data/articles';
import { locales, isLocale } from '@/i18n/config';
import { localizeCategory, localizeStaticPage } from '@/i18n/content';
import { articleHref } from '@/lib/articles';
import { getContent } from '@/lib/content';
import { fixedRouteSegments, resolveRoute } from '@/lib/routing';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 60;

/** With a database, article pages are rendered on first request so new stories need no rebuild. */
export function generateStaticParams() {
  const articleSegments = hasDatabase() ? [] : bundled.map((a) => articleHref(a).slice(1).split('/'));
  return locales.flatMap((locale) => [...fixedRouteSegments(), ...articleSegments].map((slug) => ({ locale, slug })));
}

function localeFrom(params: { locale?: string }): 'en' | 'bn' {
  return isLocale(params.locale) ? params.locale : 'en';
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string[] }> }): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = localeFrom({ locale: rawLocale });
  const route = resolveRoute(slug, (await getContent(locale)).articles);
  const path = `/${slug.join('/')}`;
  switch (route.kind) {
    case 'article': {
      const other = locale === 'en' ? 'bn' : 'en';
      const translated = (await getContent(other)).articles.some((a) => a.id === route.article.id);
      return pageMetadata({
        title: route.article.headline,
        description: route.article.summary,
        path,
        locale,
        article: { image: route.article.image, publishedTime: route.article.publishedAt, languages: translated ? ['en', 'bn'] : [locale] },
      });
    }
    case 'category': {
      const category = localizeCategory(route.category, locale);
      const sub = category.subcategories.find((s) => s.slug === route.subcategory);
      return pageMetadata({ title: sub ? `${sub.name} — ${category.name}` : category.name, description: category.description, path, locale });
    }
    case 'static': {
      const page = localizeStaticPage(route.page, locale);
      return pageMetadata({ title: page.title, path, locale });
    }
    default:
      return {};
  }
}

export default async function CatchAllPage({ params }: { params: Promise<{ locale: string; slug: string[] }> }) {
  const { locale: rawLocale, slug } = await params;
  const locale = localeFrom({ locale: rawLocale });
  const route = resolveRoute(slug, (await getContent(locale)).articles);
  switch (route.kind) {
    case 'article':
      return <ArticlePage article={route.article} locale={locale} />;
    case 'category':
      return <CategoryPage category={localizeCategory(route.category, locale)} subcategory={route.subcategory} locale={locale} />;
    case 'static':
      return <StaticPageView page={localizeStaticPage(route.page, locale)} locale={locale} />;
    default:
      notFound();
  }
}
