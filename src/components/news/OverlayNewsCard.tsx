import Image from 'next/image';
import Link from '@/components/i18n/LocaleLink';
import { isUpload } from '@/lib/uploads';
import type { ArticleImage } from '@/types/article';
import styles from './news.module.css';

interface Props {
  href: string;
  image: ArticleImage;
  title: string;
  prefix?: string;
  metaPrimary: string;
  metaSecondary?: string;
  dateTime: string;
  aspect: string;
  titleSize: number;
  tracking?: number;
  padding: number;
  /** "feature": full black fade; "gallery": lighter 70% fade. */
  variant: 'feature' | 'gallery';
  sizes: string;
  as?: 'h2' | 'h3' | 'h4';
  className?: string;
}

/** `.card-overlay`: image with a bottom gradient and white text overlaid. */
export function OverlayNewsCard({
  href, image, title, prefix, metaPrimary, metaSecondary, dateTime, aspect, titleSize, tracking,
  padding, variant, sizes, as: Tag = 'h3', className,
}: Props) {
  return (
    <article className={`${styles.overlay} ${className ?? ''}`} style={{ aspectRatio: aspect }}>
      <Image src={image.src} alt={image.alt} fill sizes={sizes} unoptimized={isUpload(image.src)} className={styles.overlayImg} style={{ objectPosition: image.position }} />
      <Link
        href={href}
        className={`${styles.overlayContent} ${variant === 'feature' ? styles.overlayFeature : styles.overlayGallery}`}
        style={{ padding }}
      >
        <div className={`meta ${styles.meta} ${styles.metaLight}`}>
          <time dateTime={dateTime}>{metaPrimary}</time>
          {metaSecondary && (
            <span className={styles.metaSection}>
              <span className={styles.dot} aria-hidden="true" />
              {metaSecondary}
            </span>
          )}
        </div>
        <Tag
          className={`headline ${titleSize === 28 ? 'headline-28' : ''} ${styles.overlayTitle}`}
          style={{ fontSize: titleSize, lineHeight: `${titleSize}px`, letterSpacing: `calc(${tracking ?? 0}px + var(--headline-track))` }}
        >
          {prefix && (
            <>
              <span className="prefix">{prefix}</span> /{' '}
            </>
          )}
          {title}
        </Tag>
      </Link>
    </article>
  );
}
