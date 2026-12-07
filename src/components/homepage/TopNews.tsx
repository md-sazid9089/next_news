import { ArrowRight } from 'lucide-react';
import Link from '@/components/i18n/LocaleLink';
import { HorizontalNewsCard } from '@/components/news/HorizontalNewsCard';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import type { Article } from '@/types/article';
import styles from './MainNewsGrid.module.css';

/** Column 1: red TOP NEWS label, seven thumbnail stories and a MORE NEWS link. */
export function TopNews({ articles, locale = 'en' }: { articles: Article[]; locale?: Locale }) {
  return (
    <section className={styles.topNews} aria-labelledby="top-news-heading">
      <h2 id="top-news-heading" className={styles.topNewsLabel}>
        <Link href="/top-news-center">{t(locale, 'topNews')}</Link>
      </h2>
      <div className={styles.topNewsList}>
        {articles.map((article) => (
          <div key={article.id} className={styles.topNewsItem}>
            <HorizontalNewsCard article={article} thumbWidth={117} thumbAspect="3 / 2" titleSize={19} as="h3" />
          </div>
        ))}
      </div>
      <Link href="/top-news-center" className={styles.moreNews}>
        <span>{t(locale, 'moreNews')}</span>
        <ArrowRight size={22} strokeWidth={1.8} aria-hidden="true" />
      </Link>
    </section>
  );
}
