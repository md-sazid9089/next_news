import Link from '@/components/i18n/LocaleLink';
import { getAuthor } from '@/data/authors';
import { localizeAuthor } from '@/i18n/content';
import type { Article } from '@/types/article';
import { Headline } from './Headline';
import { NewsMetadata } from './NewsMetadata';
import styles from './news.module.css';

interface Props {
  article: Article;
  titleSize?: number;
  tracking?: number;
  as?: 'h3' | 'h4' | 'h5' | 'h6';
  showAuthor?: boolean;
  showSection?: boolean;
  time?: 'relative' | 'date';
  showIntro?: boolean;
  /** Gap between headline, author and metadata (reference uses 12px, or 20px in Feature). */
  contentGap?: number;
  className?: string;
}

/** Text-only story: headline, optional author line and metadata. */
export function TextNewsCard({
  article,
  titleSize = 20,
  tracking = 0.6,
  as = 'h5',
  showAuthor,
  showSection = true,
  time = 'relative',
  showIntro,
  contentGap,
  className,
}: Props) {
  const baseAuthor = showAuthor ? getAuthor(article.authorId) : undefined;
  const author = baseAuthor ? localizeAuthor(baseAuthor, article.locale ?? 'en') : undefined;
  return (
    <article className={`${styles.card} ${styles.textCard} ${className ?? ''}`}>
      <div className={styles.content} style={contentGap ? { gap: contentGap } : undefined}>
        <Headline article={article} as={as} size={titleSize} tracking={tracking} />
        {author && (
          <div className={`meta ${styles.author}`}>
            <Link href={`/author/${author.slug}`}>{author.name}</Link>
          </div>
        )}
        <NewsMetadata article={article} showSection={showSection} time={time} />
        {showIntro && <p className={`intro ${styles.clamp}`} style={{ WebkitLineClamp: 2 }}>{article.summary}</p>}
      </div>
    </article>
  );
}
