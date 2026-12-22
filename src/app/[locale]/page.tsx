import type { Metadata } from 'next';
import { Fragment, type ReactNode } from 'react';
import { CategoryColumns } from '@/components/homepage/CategoryColumns';
import { EditorsPick } from '@/components/homepage/EditorsPick';
import { FeatureSection } from '@/components/homepage/FeatureSection';
import { MainNewsGrid } from '@/components/homepage/MainNewsGrid';
import { MissedNews } from '@/components/homepage/MissedNews';
import { MultimediaSection } from '@/components/homepage/MultimediaSection';
import { PhotoGallery } from '@/components/homepage/PhotoGallery';
import { PromotionalBanner } from '@/components/homepage/PromotionalBanner';
import { RegionalNewsSearch } from '@/components/homepage/RegionalNewsSearch';
import { Spotlight } from '@/components/homepage/Spotlight';
import { brand } from '@/config/brand';
import { galleries } from '@/data/galleries';
import { localizeGallery } from '@/i18n/content';
import { isLocale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { getContent } from '@/lib/content';
import { pageMetadata } from '@/lib/seo';
import styles from './page.module.css';

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  // The layout's default title stays; only the share and canonical metadata are page-specific.
  const meta = pageMetadata({ title: brand.name, description: t(locale, 'footerNotice'), path: '/', locale });
  delete meta.title;
  return meta;
}

/** Sections that share one row on the page. */
const GROUP: Record<string, string> = { 'top-news': 'opening', lead: 'opening', carousel: 'opening', supporting: 'opening', 'editors-pick': 'picks', multimedia: 'picks' };

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  const { home } = await getContent(locale);
  const blocks: Record<string, () => ReactNode> = {
    opening: () => <MainNewsGrid topNews={home.topNews} lead={home.lead} carousel={home.carousel} supporting={home.supporting} locale={locale} />,
    campaign: () => <PromotionalBanner locale={locale} />,
    spotlight: () => <Spotlight large={home.spotlight.large} small={home.spotlight.small} locale={locale} />,
    columns: () => (
      <CategoryColumns columns={home.columns.map((c) => ({ title: t(locale, c.titleKey), href: c.href, more: t(locale, c.moreKey), articles: c.articles }))} locale={locale} />
    ),
    feature: () => <FeatureSection columns={home.feature} locale={locale} />,
    regional: () => <RegionalNewsSearch />,
    picks: () => (
      <div className={styles.pickRow}>
        <EditorsPick editorsPick={home.editorsPick} slowReads={home.slowReads} locale={locale} />
        <MultimediaSection videos={home.multimedia} />
      </div>
    ),
    missed: () => home.missed.lead && <MissedNews lead={home.missed.lead} beside={home.missed.beside} imageRow={home.missed.imageRow} textRow={home.missed.textRow} locale={locale} />,
    pictures: () => <PhotoGallery galleries={galleries.map((g) => localizeGallery(g, locale))} locale={locale} />,
  };
  const order = [...new Set(home.order.map((id) => GROUP[id] ?? id))];
  return (
    <div className="container">
      {order.map((id) => (
        <Fragment key={id}>{blocks[id]?.()}</Fragment>
      ))}
    </div>
  );
}
