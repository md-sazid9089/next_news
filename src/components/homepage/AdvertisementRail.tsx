import { Advertisement } from '@/components/common/Advertisement';
import { ads } from '@/data/advertisements';
import styles from './MainNewsGrid.module.css';

/** Column 4: stacked 300x250 units. */
export function AdvertisementRail() {
  return (
    <aside className={styles.railCol} aria-label="Advertisements">
      <div className={styles.rail}>
        <Advertisement ad={ads.rail1} />
        <Advertisement ad={ads.rail2} />
        <Advertisement ad={ads.rail3} />
      </div>
    </aside>
  );
}
