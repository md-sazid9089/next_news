import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArticlePage } from '@/components/pages/ArticlePage';
import { CategoryPage } from '@/components/pages/CategoryPage';
import { StaticPageView } from '@/components/pages/StaticPageView';
import { locales, isLocale } from '@/i18n/config';
import { localizeArticle, localizeCategory, localizeStaticPage } from '@/i18n/content';
import { allRouteSegments, resolveRoute } from '@/lib/routing';
import { pageMetadata } from '@/lib/seo';

export const dynamicParams = false;

export function generateStaticParams() {
  return locales.flatMap((locale) => allRouteSegments().map((slug) => ({ locale, slug })));
}

function localeFrom(params: { locale?: string }): 'en' | 'bn' {
  return isLocale(params.locale) ? params.locale : 'en';
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string[] }> }): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = localeFrom({ locale: rawLocale });
  const route = resolveRoute(slug);
  const path = `/${slug.join('/')}`;
  switch (route.kind) {
    case 'article': {
      const article = localizeArticle(route.article, locale);
      return pageMetadata({ title: article.headline, description: article.summary, path, locale });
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
  const route = resolveRoute(slug);
  switch (route.kind) {
    case 'article':
      return <ArticlePage article={localizeArticle(route.article, locale)} locale={locale} />;
    case 'category':
      return <CategoryPage category={localizeCategory(route.category, locale)} subcategory={route.subcategory} locale={locale} />;
    case 'static':
      return <StaticPageView page={localizeStaticPage(route.page, locale)} locale={locale} />;
    default:
      notFound();
  }
}
