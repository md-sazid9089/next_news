import { SectionHeading } from '@/components/common/SectionHeading';
import type { StaticPage } from '@/data/staticPages';
import { BackButton } from './BackButton';
import styles from './pages.module.css';

export function StaticPageView({ page }: { page: StaticPage }) {
  return (
    <div className={`container ${styles.page} ${styles.narrow}`}>
      <BackButton />
      <SectionHeading as="h1" title={page.title} />
      {page.placeholder && <p className={styles.badge}>Educational placeholder — demonstration only</p>}
      <div className={styles.body}>
        {page.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
      </div>
    </div>
  );
}
