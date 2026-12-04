import { ArticleImage } from '@/components/common/ArticleImage';
import { articleHref } from '@/lib/articles';
import type { Article } from '@/types/article';
import { Headline } from './Headline';
import { NewsMetadata } from './NewsMetadata';
import styles from './news.module.css';

/** Lead story: 3:2 image, 44px headline (30px mobile), metadata and 3-line intro. */
export function LeadNewsCard({ article }: { article: Article }) {
  return (
    <article className={`${styles.card} ${styles.lead}`}>
      <ArticleImage
        image={article.image}
        aspect="3 / 2"
        sizes="(max-width: 1024px) 100vw, 33vw"
        href={articleHref(article)}
        priority
      />
      <div className={styles.content}>
        <Headline article={article} as="h1" size={44} color="var(--color-title)" className={styles.leadTitle} />
        <NewsMetadata article={article} time="date" />
        <p className={`intro ${styles.clamp}`} style={{ WebkitLineClamp: 3 }}>{article.summary}</p>
      </div>
    </article>
  );
}
