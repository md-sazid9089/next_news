import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { HorizontalNewsCard } from '@/components/news/HorizontalNewsCard';
import type { Article } from '@/types/article';
import styles from './MainNewsGrid.module.css';

/** Column 1: red TOP NEWS label, seven thumbnail stories and a MORE NEWS link. */
export function TopNews({ articles }: { articles: Article[] }) {
  return (
    <section className={styles.topNews} aria-labelledby="top-news-heading">
      <h2 id="top-news-heading" className={styles.topNewsLabel}>
        <Link href="/top-news-center">Top News</Link>
      </h2>
      <div className={styles.topNewsList}>
        {articles.map((article) => (
          <div key={article.id} className={styles.topNewsItem}>
            <HorizontalNewsCard article={article} thumbWidth={117} thumbAspect="3 / 2" titleSize={19} as="h3" />
          </div>
        ))}
      </div>
      <Link href="/top-news-center" className={styles.moreNews}>
        <span>More news</span>
        <ArrowRight size={22} strokeWidth={1.8} aria-hidden="true" />
      </Link>
    </section>
  );
}
