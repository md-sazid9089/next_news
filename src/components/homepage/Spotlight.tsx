import { Advertisement } from '@/components/common/Advertisement';
import { SectionHeading } from '@/components/common/SectionHeading';
import { StandardNewsCard } from '@/components/news/StandardNewsCard';
import { ads } from '@/data/advertisements';
import type { Article } from '@/types/article';
import styles from './Spotlight.module.css';

/** Two large stories, four smaller ones beneath and a 300px advertising column. */
export function Spotlight({ large, small }: { large: Article[]; small: Article[] }) {
  return (
    <section className={styles.section} aria-labelledby="spotlight">
      <SectionHeading title="Spotlight" href="/slow-reads" />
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
        <aside className={styles.side} aria-label="Advertisements">
          <Advertisement ad={ads.spotlight1} />
          <Advertisement ad={ads.spotlight2} />
        </aside>
      </div>
    </section>
  );
}
