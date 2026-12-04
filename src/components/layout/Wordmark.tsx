import Link from 'next/link';
import { NAMEPLATE_PATH } from './nameplatePath';
import styles from './Wordmark.module.css';

/**
 * Educational recreation of a newspaper nameplate as an inline SVG outline (not the publication's logo).
 * The box is 64px tall and stretches horizontally like the reference artwork (object-fit: fill).
 */
export function Wordmark({ size = 'header', showTag = true }: { size?: 'header' | 'footer' | 'mobile'; showTag?: boolean }) {
  return (
    <Link href="/" className={`${styles.wordmark} ${styles[size]}`} aria-label="Home — unofficial educational clone">
      <svg className={styles.art} viewBox="0 0 220 64" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d={NAMEPLATE_PATH} fill="currentColor" />
      </svg>
      {showTag && <span className={styles.tag}>Unofficial educational clone</span>}
    </Link>
  );
}
