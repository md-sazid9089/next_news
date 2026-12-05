import { brand } from '@/config/brand';
import { Advertisement } from '@/components/common/Advertisement';
import { VideoNewsCard } from '@/components/news/VideoNewsCard';
import { ads } from '@/data/advertisements';
import type { Article } from '@/types/article';
import styles from './MultimediaSection.module.css';

/** Grey panel with the Next Multimedia banner and two video stories. */
export function MultimediaSection({ videos }: { videos: Article[] }) {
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
