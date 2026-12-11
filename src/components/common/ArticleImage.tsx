import Image from 'next/image';
import { isUpload } from '@/lib/uploads';
import Link from '@/components/i18n/LocaleLink';
import type { ArticleImage as ArticleImageData } from '@/types/article';
import styles from './ArticleImage.module.css';

interface Props {
  image: ArticleImageData;
  /** CSS aspect-ratio, e.g. "16 / 9". */
  aspect: string;
  sizes: string;
  href?: string;
  priority?: boolean;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Rectangular, cropped image container. The placeholder background keeps the
 * layout stable if an image fails to load.
 */
export function ArticleImage({ image, aspect, sizes, href, priority, className, children }: Props) {
  const img = (
    <Image
      src={image.src}
      alt={image.alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={isUpload(image.src)}
      className={styles.img}
      style={{ objectPosition: image.position ?? 'center' }}
    />
  );
  return (
    <div className={`${styles.frame} ${className ?? ''}`} style={{ aspectRatio: aspect }}>
      {href ? (
        <Link href={href} tabIndex={-1} aria-hidden="true" className={styles.link}>
          {img}
        </Link>
      ) : (
        img
      )}
      {children}
    </div>
  );
}
