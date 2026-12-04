import { Advertisement } from '@/components/common/Advertisement';
import { ads } from '@/data/advertisements';
import styles from './TopAdvertisement.module.css';

/**
 * Grey band above the masthead. Measured: 128px (15px padding around a 728x90 leaderboard) from 768px up,
 * and a 97.5px band with a 320x90 mobile creative below that.
 */
export function TopAdvertisement() {
  return (
    <aside className={styles.band} aria-label="Advertisement">
      <div className={styles.desktop}><Advertisement ad={ads.leaderboard} priority /></div>
      <div className={styles.mobile}><Advertisement ad={ads.leaderboardMobile} priority /></div>
    </aside>
  );
}
