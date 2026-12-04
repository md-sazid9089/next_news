import { ArticleImage } from '@/components/common/ArticleImage';
import { articleHref } from '@/lib/articles';
import type { Article } from '@/types/article';
import { Headline } from './Headline';
import { NewsMetadata } from './NewsMetadata';
import { PlayIcon } from './PlayIcon';
import styles from './news.module.css';

/** Video story card: 16:9 thumbnail with play indicator, 28px headline, date and intro. */
export function VideoNewsCard({ article, titleSize = 28 }: { article: Article; titleSize?: number }) {
  return (
    <article className={`${styles.card} ${styles.video}`}>
      <ArticleImage image={article.image} aspect="16 / 9" sizes="(max-width: 1024px) 100vw, 27vw" href={articleHref(article)}>
        <span className={styles.videoPlay} aria-hidden="true">
          <PlayIcon size={22} />
        </span>
        {article.duration && <span className={styles.videoDuration}>{article.duration}</span>}
      </ArticleImage>
      <div className={styles.content}>
        <Headline article={article} as="h3" size={titleSize} tracking={0} className={styles.videoTitle} />
        <NewsMetadata article={article} time="date" showSection={false} />
        <p className={`intro ${styles.clamp}`} style={{ WebkitLineClamp: 2 }}>{article.summary}</p>
      </div>
    </article>
  );
}
