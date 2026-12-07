import { SectionHeading } from '@/components/common/SectionHeading';
import type { StaticPage } from '@/data/staticPages';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { BackButton } from './BackButton';
import styles from './pages.module.css';

export function StaticPageView({ page, locale = 'en' }: { page: StaticPage; locale?: Locale }) {
  return (
    <div className={`container ${styles.page} ${styles.narrow}`}>
      <BackButton label={t(locale, 'back')} />
      <SectionHeading as="h1" title={page.title} />
      {page.placeholder && <p className={styles.badge}>{t(locale, 'placeholderBadge')}</p>}
      <div className={styles.body}>
        {page.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
      </div>
    </div>
  );
}
