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

/**
 * One ad slot, sized to its placement. Creatives are plain <img> (unoptimized), so animated GIF and WebP play as
 * uploaded; campaign links open the advertiser's site with rel="sponsored".
 */
export function Advertisement({ ad, className, priority, fluid }: Props) {
  const locale = useLocale();
  const key = `ad.${ad.id}`;
  const alt = t(locale, key) === key ? ad.alt : t(locale, key);
  const label = t(locale, 'demoAdvertisement', { alt });
  const image = <Image src={ad.src} alt={alt} width={ad.width} height={ad.height} priority={priority} unoptimized className={styles.img} />;
  return (
    <div className={`${styles.slot} ${className ?? ''}`} style={fluid ? undefined : { maxWidth: ad.width }} data-campaign={ad.campaignId}>
      {/^https:\/\//.test(ad.href)
        ? <a href={ad.href} target="_blank" rel="sponsored noopener" aria-label={label} className={styles.link}>{image}</a>
        : <Link href={ad.href} aria-label={label} className={styles.link}>{image}</Link>}
      {(ad.sponsored || ad.campaignId) && <span className={styles.sponsored}>{ad.sponsored ? t(locale, 'sponsored') : locale === 'bn' ? 'বিজ্ঞাপন' : 'Advertisement'}</span>}
    </div>
  );
}
