import Link from 'next/link';
import { brand } from '@/config/brand';
import { NAMEPLATE_PATH } from './nameplatePath';
import styles from './Wordmark.module.css';

/**
 * The Next News nameplate. Desktop and footer use the full blackletter wordmark; the mobile bar uses a
 * compact N mark plus TNN so the header height and navigation controls stay unchanged.
 */
export function Wordmark({ size = 'header', showTag = true }: { size?: 'header' | 'footer' | 'mobile'; showTag?: boolean }) {
  const label = `Home — ${brand.name}`;

  if (size === 'mobile') {
    return (
      <Link href="/" className={`${styles.wordmark} ${styles.mobile}`} aria-label={label}>
        <span className={styles.monogram} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG wordmark asset is intentionally lightweight. */}
          <img src={brand.logo.dark} alt="" width={30} height={30} />
          <span className={styles.shortName}>{brand.shortName}</span>
        </span>
      </Link>
    );
  }

  return (
    <Link href="/" className={`${styles.wordmark} ${styles[size]}`} aria-label={label}>
      <svg className={styles.art} viewBox="0 0 220 64" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
        <path d={NAMEPLATE_PATH} fill="currentColor" />
      </svg>
      {showTag && <span className={styles.tag}>{brand.tagline}</span>}
    </Link>
  );
}
