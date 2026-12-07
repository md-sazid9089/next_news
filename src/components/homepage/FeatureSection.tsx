import { SectionHeading } from '@/components/common/SectionHeading';
import { OverlayNewsCard } from '@/components/news/OverlayNewsCard';
import { TextNewsCard } from '@/components/news/TextNewsCard';
import { articleHref, sectionLabel } from '@/lib/articles';
import { formatDate } from '@/lib/edition';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import type { Article } from '@/types/article';
import styles from './FeatureSection.module.css';

/** Four columns, each a tall overlay feature followed by two text stories. */
export function FeatureSection({ columns, locale = 'en' }: { columns: Article[][]; locale?: Locale }) {
  return (
    <section className={styles.section} aria-labelledby="feature">
      <SectionHeading title={t(locale, 'feature')} href="/lifestyle" />
      <div className={styles.grid}>
        {columns.map(([lead, ...rest], i) => (
          <div key={i} className={styles.column}>
            {lead && (
              <OverlayNewsCard
                href={articleHref(lead)}
                image={lead.image}
                title={lead.headline}
                prefix={lead.prefix}
                metaPrimary={formatDate(lead.publishedAt, locale)}
                metaSecondary={sectionLabel(lead)}
                dateTime={lead.publishedAt}
                aspect="3 / 4"
                titleSize={28}
                tracking={0.84}
                padding={24}
                variant="feature"
                sizes="(max-width: 1024px) 100vw, 23vw"
                className={styles.overlay}
              />
            )}
            {rest.map((a) => (
              <div key={a.id} className={styles.item}>
                <TextNewsCard article={a} titleSize={20} time="date" as="h4" contentGap={20} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
