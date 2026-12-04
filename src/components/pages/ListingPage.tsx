import { SectionHeading } from '@/components/common/SectionHeading';
import { HorizontalNewsCard } from '@/components/news/HorizontalNewsCard';
import type { Article } from '@/types/article';
import styles from './pages.module.css';

interface Props {
  title: string;
  intro?: React.ReactNode;
  articles: Article[];
  empty?: string;
  children?: React.ReactNode;
}

/** Reverse-chronological story list used by Today's News, Top News Center, search and author pages. */
export function ListingPage({ title, intro, articles, empty = 'No stories found.', children }: Props) {
  return (
    <div className={`container ${styles.page} ${styles.narrow}`}>
      <SectionHeading as="h1" title={title} />
      {intro && <div className={styles.intro}>{intro}</div>}
      {children}
      {articles.length === 0 ? (
        <p className={styles.empty}>{empty}</p>
      ) : (
        <div className={styles.list}>
          {articles.map((a) => (
            <div key={a.id} className={styles.listItem}>
              <HorizontalNewsCard article={a} thumbWidth={220} thumbAspect="16 / 9" titleSize={24} as="h2" />
              <p className={`intro ${styles.listSummary}`}>{a.summary}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
