import { SectionHeading } from '@/components/common/SectionHeading';
import type { PublicContact } from '@/config/contact';
import type { StaticPage } from '@/data/staticPages';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { BackButton } from './BackButton';
import styles from './pages.module.css';

export function StaticPageView({ page, locale = 'en', contact }: { page: StaticPage; locale?: Locale; contact?: PublicContact }) {
  return (
    <div className={`container ${styles.page} ${styles.narrow}`}>
      <BackButton label={t(locale, 'back')} />
      <SectionHeading as="h1" title={page.title} />
      {page.placeholder && <p className={styles.badge}>{t(locale, 'placeholderBadge')}</p>}
      <div className={styles.body}>
        {page.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
        {contact?.email && <p>{t(locale, 'contactEmail')}: <a href={`mailto:${contact.email}`}>{contact.email}</a></p>}
        {contact?.facebook && <p>Facebook: <a href={contact.facebook} target="_blank" rel="noopener noreferrer">{contact.facebook.replace(/^https:\/\/(www\.)?/, '').replace(/\?.*$/, '')}</a></p>}
        {contact?.x && <p>X: <a href={contact.x} target="_blank" rel="noopener noreferrer">{contact.x.replace(/^https:\/\/(www\.)?/, '').replace(/\?.*$/, '')}</a></p>}
      </div>
    </div>
  );
}
