import styles from './TopAdvertisement.module.css';

/**
 * Full-width animated brand banner above the masthead. The GIF is served locally and keeps its native
 * 2500x250 (10:1) aspect ratio at every viewport; intrinsic width/height reserve the box before load.
 */
export function TopAdvertisement() {
  return (
    <aside className={styles.banner} aria-label="The Next News header banner">
      {/* eslint-disable-next-line @next/next/no-img-element -- Animated GIF must bypass image optimization. */}
      <img src="/branding/header-banner.gif" alt="The Next News animated header banner" width={2500} height={250} />
    </aside>
  );
}
