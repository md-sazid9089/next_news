import { brand } from '@/config/brand';
import { Advertisement } from '@/components/common/Advertisement';
import { VideoNewsCard } from '@/components/news/VideoNewsCard';
import { getAds } from '@/lib/ads';
import type { Article } from '@/types/article';
import styles from './MultimediaSection.module.css';

/** Grey panel with the Next Multimedia banner and two video stories. */
export async function MultimediaSection({ videos }: { videos: Article[] }) {
  const ads = await getAds();
  return (
    <section className={styles.panel} aria-label={brand.multimediaName}>
      <Advertisement ad={ads.multimedia} fluid />
      <div className={styles.grid}>
        {videos.map((v) => (
          <VideoNewsCard key={v.id} article={v} />
        ))}
      </div>
    </section>
  );
}
