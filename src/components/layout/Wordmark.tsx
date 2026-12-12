'use client';

import Link from '@/components/i18n/LocaleLink';
import { t } from '@/i18n/messages';
import { useLocale } from '@/i18n/useLocale';
import { brand } from '@/config/brand';
import styles from './Wordmark.module.css';

/** Intrinsic size of the wordmark PNGs; passed to <img> so the box is reserved before the image loads (no CLS). */
const LOGO_WIDTH = 1200;
const LOGO_HEIGHT = 236;

/**
 * The Next News nameplate: the custom blackletter wordmark. The header, mobile bar and footer all sit on
 * light backgrounds, so they use the dark-ink variant; `tone="light"` switches to the white variant for dark surfaces.
 */
export function Wordmark({
  size = 'header',
  showTag = true,
  tone = 'dark',
}: {
  size?: 'header' | 'footer' | 'mobile';
  showTag?: boolean;
  tone?: 'dark' | 'light';
}) {
  const locale = useLocale();
  const label = t(locale, 'homeLabel', { brand: brand.name });
  const src = tone === 'light' ? brand.logo.wordmarkLight : brand.logo.wordmarkDark;

  return (
    <Link href="/" className={`${styles.wordmark} ${styles[size]}`} aria-label={label}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static brand asset with fixed intrinsic size. */}
      <img className={styles.art} src={src} alt="" width={LOGO_WIDTH} height={LOGO_HEIGHT} decoding="async" fetchPriority={size === 'footer' ? 'auto' : 'high'} />
      {showTag && size !== 'mobile' && <span className={styles.tag}>{brand.tagline}</span>}
    </Link>
  );
}
