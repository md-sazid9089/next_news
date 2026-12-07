import Link from '@/components/i18n/LocaleLink';
import { articleHref } from '@/lib/articles';
import type { Article } from '@/types/article';

type Level = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

interface Props {
  article: Article;
  as?: Level;
  size: number;
  /** Letter-spacing in px; the reference adds 0.03em on 16–28px titles. */
  tracking?: number;
  color?: string;
  className?: string;
  showPrefix?: boolean;
}

/** Headline with optional red editorial prefix separated by " / ". */
export function Headline({ article, as: Tag = 'h3', size, tracking, color, className, showPrefix = true }: Props) {
  return (
    <Tag
      className={`headline ${size === 28 ? 'headline-28' : ''} ${className ?? ''}`}
      style={{ fontSize: size, lineHeight: `${size}px`, letterSpacing: `calc(${tracking ?? 0}px + var(--headline-track))`, color }}
    >
      <Link href={articleHref(article)}>
        {showPrefix && article.prefix && (
          <>
            <span className="prefix">{article.prefix}</span> /{' '}
          </>
        )}
        {article.headline}
      </Link>
    </Tag>
  );
}
