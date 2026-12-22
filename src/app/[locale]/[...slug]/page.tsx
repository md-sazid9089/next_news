import { Website } from '@/components/pages/Website';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArticlePage } from '@/components/pages/ArticlePage';
import { CategoryPage } from '@/components/pages/CategoryPage';
import { StaticPageView } from '@/components/pages/StaticPageView';
import { hasDatabase } from '@/cms/client';
import { articles as bundled } from '@/data/articles';
import { locales, isLocale } from '@/i18n/config';
import { getCategory } from '@/data/categories';
import { localizeCategory, localizeStaticPage } from '@/i18n/content';
import { articleHref } from '@/lib/articles';
import { getContent } from '@/lib/content';
import { fixedRouteSegments, resolveRoute } from '@/lib/routing';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 300;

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
        article: {
          image: route.article.image,
          publishedTime: route.article.publishedAt,
          modifiedTime: route.article.updatedAt,
          section: (() => { const c = getCategory(route.article.category); return c && localizeCategory(c, locale).name; })(),
          languages: translated ? ['en', 'bn'] : [locale],
        },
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
      if (route.page.slug === 'about-us' || route.page.slug === 'contact-us') {
        return <Website about={route.page.slug === 'about-us'} locale={locale} title={localizeStaticPage(route.page, locale).title} />;
      }
      return <StaticPageView page={localizeStaticPage(route.page, locale)} locale={locale} />;
    default: {
      // The Bangla site never shows English text in place of a missing translation; it says so and links to the English story.
      if (locale === 'bn') {
        const english = resolveRoute(slug, (await getContent('en')).articles);
        if (english.kind === 'article') return <TranslationMissing headline={english.article.headline} href={`/${slug.join('/')}`} />;
      }
      notFound();
    }
  }
}

function TranslationMissing({ headline, href }: { headline: string; href: string }) {
  return (
    <section style={{ maxWidth: 720, margin: '48px auto', padding: '0 16px' }} data-testid="translation-missing">
      <h1 className="headline" style={{ fontSize: '1.6rem' }}>এই সংবাদটি এখনো বাংলায় প্রকাশিত হয়নি</h1>
      <p>This story is not yet available in Bangla.</p>
      <p lang="en"><a href={`/en${href}`} hrefLang="en">Read in English: {headline}</a></p>
    </section>
  );
}
