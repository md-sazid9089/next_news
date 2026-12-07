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
import { galleries } from '@/data/galleries';
import { homepage as h } from '@/data/homepage';
import { localizeGallery } from '@/i18n/content';
import { isLocale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { getArticleById, getArticles } from '@/lib/articles';
import styles from './page.module.css';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  return (
    <div className="container">
      <MainNewsGrid
        topNews={getArticles(h.topNews, locale)}
        lead={getArticleById(h.lead, locale)}
        carousel={getArticles(h.carousel, locale)}
        supporting={{ withImage: getArticles(h.supporting.withImage, locale), textOnly: getArticles(h.supporting.textOnly, locale) }}
        locale={locale}
      />
      <PromotionalBanner locale={locale} />
      <Spotlight large={getArticles(h.spotlight.large, locale)} small={getArticles(h.spotlight.small, locale)} locale={locale} />
      <CategoryColumns
        columns={h.categoryColumns.map((c) => ({ title: t(locale, c.titleKey), href: c.href, more: t(locale, c.moreKey), articles: getArticles(c.ids, locale) }))}
        locale={locale}
      />
      <FeatureSection columns={h.feature.map((ids) => getArticles(ids, locale))} locale={locale} />
      <RegionalNewsSearch />
      <div className={styles.pickRow}>
        <EditorsPick editorsPick={getArticles(h.editorsPick, locale)} slowReads={getArticles(h.slowReads, locale)} locale={locale} />
        <MultimediaSection videos={getArticles(h.multimedia, locale)} />
      </div>
      <MissedNews
        lead={getArticleById(h.missed.lead, locale)}
        beside={getArticles(h.missed.beside, locale)}
        imageRow={getArticles(h.missed.imageRow, locale)}
        textRow={getArticles(h.missed.textRow, locale)}
        locale={locale}
      />
      <PhotoGallery galleries={galleries.map((g) => localizeGallery(g, locale))} locale={locale} />
    </div>
  );
}
