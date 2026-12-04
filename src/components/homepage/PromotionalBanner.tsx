import { Advertisement } from '@/components/common/Advertisement';
import { ads } from '@/data/advertisements';
import styles from './PromotionalBanner.module.css';

/** Campaign strip between the opening block and Spotlight: wide creative from 768px up, a dedicated mobile creative below. */
export function PromotionalBanner() {
  return (
    <aside className={styles.banner} aria-label="Campaign">
      <div className={styles.desktop}><Advertisement ad={ads.campaign} fluid /></div>
      <div className={styles.mobile}><Advertisement ad={ads.campaignMobile} fluid /></div>
    </aside>
  );
}
