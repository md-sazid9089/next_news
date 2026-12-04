import { StandardNewsCard } from '@/components/news/StandardNewsCard';
import { TextNewsCard } from '@/components/news/TextNewsCard';
import type { Article } from '@/types/article';
import styles from './MainNewsGrid.module.css';

/** Column 3: narrow column of two image stories followed by two text-only opinion pieces. */
export function SupportingStories({ withImage, textOnly }: { withImage: Article[]; textOnly: Article[] }) {
  return (
    <section className={styles.supportCol} aria-label="More stories">
      <div className={styles.supportList}>
        {withImage.map((article) => (
          <div key={article.id} className={styles.supportItem}>
            <StandardNewsCard article={article} aspect="3 / 2" titleSize={20} tracking={0.6} as="h3" time="date" sizes="(max-width: 1024px) 50vw, 15vw" />
          </div>
        ))}
        {textOnly.map((article) => (
          <div key={article.id} className={`${styles.supportItem} ${styles.supportText}`}>
            <TextNewsCard article={article} titleSize={20} showAuthor as="h3" />
          </div>
        ))}
      </div>
    </section>
  );
}
