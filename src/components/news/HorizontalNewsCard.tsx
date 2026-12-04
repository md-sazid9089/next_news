import { ArticleImage } from '@/components/common/ArticleImage';
import { articleHref } from '@/lib/articles';
import type { Article } from '@/types/article';
import { Headline } from './Headline';
import { NewsMetadata } from './NewsMetadata';
import styles from './news.module.css';

interface Props {
  article: Article;
  thumbWidth: number;
  thumbAspect?: string;
  titleSize?: number;
  tracking?: number;
  as?: 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  showSection?: boolean;
  time?: 'relative' | 'date';
  className?: string;
}

/** `.card-image-aside`: fixed-width thumbnail on the left, headline + metadata on the right. */
export function HorizontalNewsCard({
  article,
  thumbWidth,
  thumbAspect = '3 / 2',
  titleSize = 19,
  tracking,
  as = 'h6',
  showSection = true,
  time = 'relative',
  className,
}: Props) {
  return (
    <article className={`${styles.aside} ${className ?? ''}`} style={{ ['--thumb' as string]: `${thumbWidth}px` }}>
      <div className={styles.asideThumb}>
        <ArticleImage image={article.image} aspect={thumbAspect} sizes={`${thumbWidth * 2}px`} href={articleHref(article)} />
      </div>
      <div className={styles.asideContent}>
        <Headline article={article} as={as} size={titleSize} tracking={tracking} />
        <NewsMetadata article={article} showSection={showSection} time={time} />
      </div>
    </article>
  );
}
