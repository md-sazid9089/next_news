import { Advertisement } from '@/components/common/Advertisement';
import { ads } from '@/data/advertisements';
import styles from './TopAdvertisement.module.css';

/** Grey band with a centred 728x90 leaderboard above the masthead (measured 128px tall). */
export function TopAdvertisement() {
  return (
    <aside className={styles.band} aria-label="Advertisement">
      <Advertisement ad={ads.leaderboard} priority />
    </aside>
  );
}
