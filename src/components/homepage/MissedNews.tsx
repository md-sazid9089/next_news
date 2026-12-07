import { SectionHeading } from '@/components/common/SectionHeading';
import { StandardNewsCard } from '@/components/news/StandardNewsCard';
import { ArticleImage } from '@/components/common/ArticleImage';
import { Headline } from '@/components/news/Headline';
import { NewsMetadata } from '@/components/news/NewsMetadata';
import { articleHref } from '@/lib/articles';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import type { Article } from '@/types/article';
import styles from './MissedNews.module.css';

interface Props {
  lead: Article;
  beside: Article[];
  imageRow: Article[];
  textRow: Article[];
  locale?: Locale;
}

/** "In Case You Missed It": horizontal lead, two text-first cards, then 5 image + 5 text stories. */
export function MissedNews({ lead, beside, imageRow, textRow, locale = 'en' }: Props) {
  return (
    <section className={styles.section} aria-labelledby="icymi">
      <SectionHeading title={t(locale, 'missedNews')} href="/todays-news" />
      <div className={styles.top}>
        <article className={styles.lead}>
          <div className={styles.leadImage}>
            <ArticleImage image={lead.image} aspect="4 / 3" sizes="(max-width: 1024px) 100vw, 25vw" href={articleHref(lead)} />
          </div>
          <div className={styles.leadContent}>
            <Headline article={lead} as="h3" size={28} tracking={0.84} />
            <NewsMetadata article={lead} time="date" />
            <p className="intro">{lead.summary}</p>
          </div>
        </article>
        <div className={styles.beside}>
          {beside.map((a) => (
            <StandardNewsCard key={a.id} article={a} imageBelow showIntro time="date" aspect="16 / 9" titleSize={20} sizes="(max-width: 1024px) 100vw, 23vw" />
          ))}
        </div>
      </div>
      <div className={styles.row}>
        {imageRow.map((a) => (
          <StandardNewsCard key={a.id} article={a} aspect="16 / 9" titleSize={20} time="date" sizes="(max-width: 1024px) 100vw, 18vw" />
        ))}
        {textRow.map((a) => (
          <StandardNewsCard key={a.id} article={a} showImage={false} titleSize={20} time="date" className={styles.textCard} />
        ))}
      </div>
    </section>
  );
}
