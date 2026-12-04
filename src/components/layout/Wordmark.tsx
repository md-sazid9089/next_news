import Link from 'next/link';
import styles from './Wordmark.module.css';

/**
 * Educational recreation of a newspaper nameplate rendered as live text in a
 * public blackletter typeface. It is not the publication's logo artwork.
 */
export function Wordmark({ size = 'header', showTag = true }: { size?: 'header' | 'footer' | 'mobile'; showTag?: boolean }) {
  return (
    <Link href="/" className={`${styles.wordmark} ${styles[size]}`} aria-label="Home — unofficial educational clone">
      <span className={styles.name}>The Daily Star</span>
      {showTag && <span className={styles.tag}>Unofficial educational clone</span>}
    </Link>
  );
}
