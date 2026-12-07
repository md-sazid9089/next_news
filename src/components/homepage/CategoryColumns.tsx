import Link from '@/components/i18n/LocaleLink';
import { SectionHeading } from '@/components/common/SectionHeading';
import { HorizontalNewsCard } from '@/components/news/HorizontalNewsCard';
import { StandardNewsCard } from '@/components/news/StandardNewsCard';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import type { Article } from '@/types/article';
import styles from './CategoryColumns.module.css';

export interface CategoryColumn {
  title: string;
  href: string;
  more: string;
  articles: Article[];
}

/** Opinion / Business / Sports / Entertainment: four adjacent columns. */
export function CategoryColumns({ columns, locale = 'en' }: { columns: CategoryColumn[]; locale?: Locale }) {
  return (
    <section className={styles.section} aria-label={t(locale, 'sections')}>
      <div className={styles.grid}>
        {columns.map(({ title, href, more, articles: [lead, ...rest] }) => (
          <div key={title} className={styles.column}>
            <div className={styles.body}>
              <SectionHeading title={title} href={href} />
              {lead && (
                <div className={styles.lead}>
                  <StandardNewsCard article={lead} aspect="16 / 9" titleSize={20} showSection={false} sizes="(max-width: 1024px) 100vw, 23vw" />
                </div>
              )}
              <div>
                {rest.map((a) => (
                  <div key={a.id} className={styles.item}>
                    <HorizontalNewsCard article={a} thumbWidth={110} thumbAspect="16 / 9" titleSize={19} showSection={false} />
                  </div>
                ))}
              </div>
            </div>
            <Link href={href} className={styles.more}>{more}</Link>
          </div>
        ))}
      </div>
    </section>
  );
}
