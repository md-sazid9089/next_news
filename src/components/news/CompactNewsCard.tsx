import Image from 'next/image';
import Link from '@/components/i18n/LocaleLink';
import { articleHref } from '@/lib/articles';
import { isUpload } from '@/lib/uploads';
import type { Article } from '@/types/article';
import { PlayIcon } from './PlayIcon';
import styles from './news.module.css';

/** Masthead story: 64x64 thumbnail with video badge and a 16px headline. */
export function CompactNewsCard({ article }: { article: Article }) {
  const href = articleHref(article);
  return (
    <article className={styles.compact}>
      <Link href={href} className={styles.compactThumb} tabIndex={-1} aria-hidden="true">
        <Image src={article.image.src} alt="" fill sizes="128px" unoptimized={isUpload(article.image.src)} style={{ objectFit: 'cover', objectPosition: article.image.position }} />
        {article.type === 'video' && <PlayIcon size={24} className={styles.compactPlay} />}
      </Link>
      <h2 className={`headline ${styles.compactTitle}`}>
        <Link href={href}>{article.headline}</Link>
      </h2>
    </article>
  );
}
