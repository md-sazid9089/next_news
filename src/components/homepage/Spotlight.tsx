import { VideoAd } from '@/components/common/VideoAd';
import { videoSource } from '@/lib/videoAds';
import { Advertisement } from '@/components/common/Advertisement';
import { SectionHeading } from '@/components/common/SectionHeading';
import { StandardNewsCard } from '@/components/news/StandardNewsCard';
import { getAds, getVideoAds } from '@/lib/ads';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import type { Article } from '@/types/article';
import styles from './Spotlight.module.css';

/** Two large stories, four smaller ones beneath and a 300px advertising column. */
export async function Spotlight({ large, small, locale = 'en' }: { large: Article[]; small: Article[]; locale?: Locale }) {
  const [ads, videos] = await Promise.all([getAds(), getVideoAds()]);
  const video = (premium: boolean) => {
    const c = premium ? videos.premium : videos.standard;
    if (!c) return null;
    return <VideoAd key={c.id} source={videoSource(c)!} fallback={c.creativeSrc} campaignId={c.id} premium={premium} locale={locale}
      advertiser={(locale === 'bn' && c.advertiserBn) || c.advertiser} sponsored={c.sponsored}
      cta={(locale === 'bn' ? c.ctaBn : c.cta) || ''} href={c.href} />;
  };
  const standard = video(false);
  return (
    <section className={styles.section} aria-labelledby="spotlight">
      <SectionHeading title={t(locale, 'spotlight')} href="/slow-reads" />
      <div className={styles.layout}>
        <div className={styles.main}>
          <div className={styles.large}>
            {large.map((a) => (
              <StandardNewsCard key={a.id} article={a} aspect="16 / 9" titleSize={28} tracking={0.84} showIntro time="date" sizes="(max-width: 1024px) 100vw, 36vw" />
            ))}
          </div>
          <div className={styles.small}>
            {small.map((a) => (
              <StandardNewsCard key={a.id} article={a} aspect="16 / 9" titleSize={20} time="date" contentGap={24} sizes="(max-width: 1024px) 100vw, 18vw" />
            ))}
          </div>
        </div>
        <aside className={standard ? styles.videoSide : styles.side} aria-label={t(locale, 'advertisements')}>
          {standard}
          <Advertisement ad={ads.spotlight1} />
          <Advertisement ad={ads.spotlight2} />
        </aside>
      </div>
      {video(true)}
    </section>
  );
}
