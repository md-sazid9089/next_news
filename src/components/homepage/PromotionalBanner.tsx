import { Advertisement } from '@/components/common/Advertisement';
import { getAds } from '@/lib/ads';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import styles from './PromotionalBanner.module.css';

/** Campaign strip between the opening block and Spotlight: wide creative from 768px up, a dedicated mobile creative below. */
export async function PromotionalBanner({ locale = 'en' }: { locale?: Locale }) {
  const ads = await getAds();
  return (
    <aside className={styles.banner} aria-label={t(locale, 'campaign')}>
      <div className={styles.desktop}><Advertisement ad={ads.campaign} fluid /></div>
      <div className={styles.mobile}><Advertisement ad={ads.campaignMobile} fluid /></div>
    </aside>
  );
}
