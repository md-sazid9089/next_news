import { LeadNewsCard } from '@/components/news/LeadNewsCard';
import type { Article } from '@/types/article';
import { NewsCarousel } from './NewsCarousel';
import styles from './MainNewsGrid.module.css';

/** Column 2: lead story with the secondary carousel beneath it. */
export function LeadStory({ lead, carousel }: { lead: Article; carousel: Article[] }) {
  return (
    <section className={styles.leadCol} aria-label="Lead story">
      <LeadNewsCard article={lead} />
      <NewsCarousel articles={carousel} />
    </section>
  );
}
