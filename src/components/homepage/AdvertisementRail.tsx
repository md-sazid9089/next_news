import { Advertisement } from '@/components/common/Advertisement';
import { getAds } from '@/lib/ads';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import styles from './MainNewsGrid.module.css';

/** Column 4: stacked 300x250 units. */
export async function AdvertisementRail({ locale = 'en' }: { locale?: Locale }) {
  const ads = await getAds();
  return (
    <aside className={styles.railCol} aria-label={t(locale, 'advertisements')}>
      <div className={styles.rail}>
        <Advertisement ad={ads.rail1} />
        <Advertisement ad={ads.rail2} />
        <Advertisement ad={ads.rail3} />
      </div>
    </aside>
  );
}
