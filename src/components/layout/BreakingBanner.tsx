import Link from '@/components/i18n/LocaleLink';
import { articleHref } from '@/lib/articles';
import type { Locale } from '@/i18n/config';
import type { Article } from '@/types/article';
import styles from './BreakingBanner.module.css';

/** A slim banner under the header while editors have breaking news switched on. Renders nothing otherwise. */
export function BreakingBanner({ stories, locale }: { stories: Article[]; locale: Locale }) {
  if (!stories.length) return null;
  return (
    <aside className={styles.bar} aria-label={locale === 'bn' ? 'ব্রেকিং নিউজ' : 'Breaking news'} data-testid="breaking-banner">
      <div className={styles.inner}>
        <strong className={styles.label}>{locale === 'bn' ? 'ব্রেকিং' : 'Breaking'}</strong>
        <ul className={styles.list}>
          {stories.map((a) => (
            <li key={a.id}><Link href={articleHref(a)}>{a.headline}</Link></li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
