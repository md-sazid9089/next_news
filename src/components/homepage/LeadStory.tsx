import { LeadNewsCard } from '@/components/news/LeadNewsCard';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import type { Article } from '@/types/article';
import { NewsCarousel } from './NewsCarousel';
import styles from './MainNewsGrid.module.css';

/** Column 2: lead story with the secondary carousel beneath it. */
export function LeadStory({ lead, carousel, locale = 'en' }: { lead?: Article; carousel: Article[]; locale?: Locale }) {
  return (
    <section className={styles.leadCol} aria-label={t(locale, 'leadStory')}>
      {lead && <LeadNewsCard article={lead} />}
      {carousel.length > 0 && <NewsCarousel articles={carousel} />}
    </section>
  );
}
