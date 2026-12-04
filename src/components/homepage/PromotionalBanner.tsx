import { Advertisement } from '@/components/common/Advertisement';
import { ads } from '@/data/advertisements';
import styles from './PromotionalBanner.module.css';

/** Full-width campaign strip between the opening block and Spotlight (1520x100 creative). */
export function PromotionalBanner() {
  return (
    <aside className={styles.banner} aria-label="Campaign">
      <Advertisement ad={ads.campaign} fluid />
    </aside>
  );
}
