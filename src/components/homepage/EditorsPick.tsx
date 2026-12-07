import Link from '@/components/i18n/LocaleLink';
import { Tabs } from '@/components/common/Tabs';
import { articleHref } from '@/lib/articles';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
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
export function EditorsPick({ editorsPick, slowReads, locale = 'en' }: { editorsPick: Article[]; slowReads: Article[]; locale?: Locale }) {
  return (
    <section className={styles.section} aria-label={t(locale, 'editorPickAndSlowReads')}>
      <Tabs
        items={[
          { id: 'editors-pick', label: t(locale, 'editorPickTab'), content: <NumberedList articles={editorsPick} /> },
          { id: 'slow-reads', label: t(locale, 'slowReads'), content: <NumberedList articles={slowReads} /> },
        ]}
      />
    </section>
  );
}
