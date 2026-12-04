import { ArticleImage } from '@/components/common/ArticleImage';
import { articleHref } from '@/lib/articles';
import type { Article } from '@/types/article';
import { Headline } from './Headline';
import { NewsMetadata } from './NewsMetadata';
import styles from './news.module.css';

export interface StandardNewsCardProps {
  article: Article;
  aspect?: string;
  titleSize?: number;
  tracking?: number;
  as?: 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  sizes?: string;
  priority?: boolean;
  showImage?: boolean;
  showIntro?: boolean;
  introLines?: number;
  showSection?: boolean;
  time?: 'relative' | 'date';
  /** Render text block above the image (ICYMI side cards). */
  imageBelow?: boolean;
  /** Gap between headline, metadata and intro (12px by default; the Spotlight small cards use 24px). */
  contentGap?: number;
  className?: string;
}

/** Image-on-top card: the reference `.card` with `.card-image-col` + `.card-content`. */
export function StandardNewsCard({
  article,
  aspect = '16 / 9',
  titleSize = 20,
  tracking = 0.6,
  as = 'h3',
  sizes = '(max-width: 1024px) 100vw, 25vw',
  priority,
  showImage = true,
  showIntro,
  introLines = 2,
  showSection = true,
  time = 'relative',
  imageBelow,
  contentGap,
  className,
}: StandardNewsCardProps) {
  return (
    <article className={`${styles.card} ${imageBelow ? styles.imageBelow : ''} ${className ?? ''}`}>
      {showImage && (
        <ArticleImage image={article.image} aspect={aspect} sizes={sizes} href={articleHref(article)} priority={priority} />
      )}
      <div className={styles.content} style={contentGap ? { gap: contentGap } : undefined}>
        <Headline article={article} as={as} size={titleSize} tracking={tracking} />
        {article.byline && <div className={`meta ${styles.byline}`}>{article.byline}</div>}
        <NewsMetadata article={article} showSection={showSection} time={time} />
        {showIntro && (
          <p className={`intro ${styles.clamp}`} style={{ WebkitLineClamp: introLines }}>
            {article.summary}
          </p>
        )}
      </div>
    </article>
  );
}
