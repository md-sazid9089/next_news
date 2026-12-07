'use client';

import Image from 'next/image';
import Link from '@/components/i18n/LocaleLink';
import type { Advertisement as Ad } from '@/types/article';
import { t } from '@/i18n/messages';
import { useLocale } from '@/i18n/useLocale';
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
  const locale = useLocale();
  const key = `ad.${ad.id}`;
  const alt = t(locale, key) === key ? ad.alt : t(locale, key);
  return (
    <div className={`${styles.slot} ${className ?? ''}`} style={fluid ? undefined : { maxWidth: ad.width }}>
      <Link href={ad.href} aria-label={t(locale, 'demoAdvertisement', { alt })} className={styles.link}>
        <Image
          src={ad.src}
          alt={alt}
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
