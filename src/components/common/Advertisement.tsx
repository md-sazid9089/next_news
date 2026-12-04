import Image from 'next/image';
import Link from 'next/link';
import type { Advertisement as Ad } from '@/types/article';
import styles from './Advertisement.module.css';

interface Props {
  ad: Ad;
  className?: string;
  priority?: boolean;
  /** When true the creative stretches to the container width. */
  fluid?: boolean;
}

/** Local demonstration ad slot, sized to the measured placement. */
export function Advertisement({ ad, className, priority, fluid }: Props) {
  return (
    <div className={`${styles.slot} ${className ?? ''}`} style={fluid ? undefined : { maxWidth: ad.width }}>
      <Link href={ad.href} aria-label={`${ad.alt} (demonstration advertisement)`} className={styles.link}>
        <Image
          src={ad.src}
          alt={ad.alt}
          width={ad.width}
          height={ad.height}
          priority={priority}
          unoptimized
          className={styles.img}
        />
      </Link>
    </div>
  );
}
