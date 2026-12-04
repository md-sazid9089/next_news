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
import { getArticleById, getArticles } from '@/lib/articles';
import styles from './page.module.css';

/** Homepage, top to bottom in the order of the reference capture. */
export default function HomePage() {
  return (
    <div className="container">
      <MainNewsGrid
        topNews={getArticles(h.topNews)}
        lead={getArticleById(h.lead)}
        carousel={getArticles(h.carousel)}
        supporting={{ withImage: getArticles(h.supporting.withImage), textOnly: getArticles(h.supporting.textOnly) }}
      />
      <PromotionalBanner />
      <Spotlight large={getArticles(h.spotlight.large)} small={getArticles(h.spotlight.small)} />
      <CategoryColumns
        columns={h.categoryColumns.map((c) => ({ title: c.title, href: c.href, more: c.more, articles: getArticles(c.ids) }))}
      />
      <FeatureSection columns={h.feature.map((ids) => getArticles(ids))} />
      <RegionalNewsSearch />
      <div className={styles.pickRow}>
        <EditorsPick editorsPick={getArticles(h.editorsPick)} slowReads={getArticles(h.slowReads)} />
        <MultimediaSection videos={getArticles(h.multimedia)} />
      </div>
      <MissedNews
        lead={getArticleById(h.missed.lead)}
        beside={getArticles(h.missed.beside)}
        imageRow={getArticles(h.missed.imageRow)}
        textRow={getArticles(h.missed.textRow)}
      />
      <PhotoGallery galleries={galleries} />
    </div>
  );
}
