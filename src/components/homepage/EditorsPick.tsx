import Link from 'next/link';
import { Tabs } from '@/components/common/Tabs';
import { articleHref } from '@/lib/articles';
import type { Article } from '@/types/article';
import styles from './EditorsPick.module.css';

function NumberedList({ articles }: { articles: Article[] }) {
  return (
    <ol className={styles.list}>
      {articles.map((a) => (
        <li key={a.id} className={styles.item}>
          <h3 className={`headline ${styles.title}`}>
            <Link href={articleHref(a)}>{a.headline}</Link>
          </h3>
        </li>
      ))}
    </ol>
  );
}

/** Tabbed "Editor's Pick" / "Slow Reads" list of five numbered stories. */
export function EditorsPick({ editorsPick, slowReads }: { editorsPick: Article[]; slowReads: Article[] }) {
  return (
    <section className={styles.section} aria-label="Editor's Pick and Slow Reads">
      <Tabs
        items={[
          { id: 'editors-pick', label: "Editor's Pick", content: <NumberedList articles={editorsPick} /> },
          { id: 'slow-reads', label: 'Slow Reads', content: <NumberedList articles={slowReads} /> },
        ]}
      />
    </section>
  );
}
