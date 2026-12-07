import { formatDate, formatRelative } from '@/lib/edition';
import { sectionLabel } from '@/lib/articles';
import type { Article } from '@/types/article';
import styles from './news.module.css';

interface Props {
  article: Article;
  /** "relative" shows "3 HOUR(S)" for same-day stories (reference default). */
  time?: 'relative' | 'date';
  showSection?: boolean;
  light?: boolean;
  className?: string;
}

export function NewsMetadata({ article, time = 'relative', showSection = true, light, className }: Props) {
  const label = time === 'relative' ? formatRelative(article.publishedAt, article.locale) : formatDate(article.publishedAt, article.locale);
  return (
    <div className={`meta ${styles.meta} ${light ? styles.metaLight : ''} ${className ?? ''}`}>
      <time dateTime={article.publishedAt}>{label}</time>
      {showSection && (
        <span className={styles.metaSection}>
          <span className={styles.dot} aria-hidden="true" />
          {sectionLabel(article)}
        </span>
      )}
    </div>
  );
}
