'use client';

import Link from '@/components/i18n/LocaleLink';
import { SectionHeading } from '@/components/common/SectionHeading';
import { t } from '@/i18n/messages';
import { useLocale } from '@/i18n/useLocale';
import styles from './pages.module.css';

export function NotFoundContent() {
  const locale = useLocale();
  return (
    <div className={`container ${styles.page} ${styles.narrow}`}>
      <SectionHeading as="h1" title={t(locale, 'notFoundHeading')} />
      <div className={styles.body}>
        <p>{t(locale, 'notFoundLong')}</p>
        <p>
          <Link href="/" style={{ textDecoration: 'underline' }}>{t(locale, 'returnHome')}</Link> {t(locale, 'or')}{' '}
          <Link href="/search" style={{ textDecoration: 'underline' }}>{t(locale, 'searchArchive')}</Link>.
        </p>
      </div>
    </div>
  );
}
