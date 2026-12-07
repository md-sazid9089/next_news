import { brand } from '@/config/brand';
import { Facebook, Instagram, Linkedin, Twitter, Youtube } from 'lucide-react';
import LocaleLink from '@/components/i18n/LocaleLink';
import { getStaticPage } from '@/data/staticPages';
import { localizeStaticPage } from '@/i18n/content';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { footerLinks } from './footerLinks';
import { Wordmark } from './Wordmark';
import styles from './Footer.module.css';

function PinterestGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M11 7.5c2.8-.6 5 1 5 3.4 0 2.3-1.5 4-3.4 4-.9 0-1.6-.5-1.8-1.1L10 19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const social = [
  { label: 'Facebook', href: brand.social.facebook, icon: <Facebook size={18} /> },
  { label: 'YouTube', href: brand.social.youtube, icon: <Youtube size={18} /> },
  { label: 'X (Twitter)', href: brand.social.x, icon: <Twitter size={18} /> },
  { label: 'Pinterest', href: brand.social.pinterest, icon: <PinterestGlyph /> },
  { label: 'LinkedIn', href: brand.social.linkedin, icon: <Linkedin size={18} /> },
  { label: 'Instagram', href: brand.social.instagram, icon: <Instagram size={18} /> },
];

function footerLabel(href: string, locale: Locale): string {
  const slug = href.replace(/^\//, '');
  const page = getStaticPage(slug);
  return page ? localizeStaticPage(page, locale).title : href;
}

export function Footer({ locale = 'en' }: { locale?: Locale }) {
  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.top}>
          <Wordmark size="footer" />
          <div className={styles.follow}>
            <span className={styles.followLabel}>{t(locale, 'followUs')}</span>
            <ul className={styles.social}>
              {social.map((s) => (
                <li key={s.label}>
                  <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={t(locale, 'externalDemoLink', { label: s.label })}>
                    {s.icon}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <nav aria-label={t(locale, 'footerNav')}>
          <ul className={styles.links}>
            {footerLinks.map((l) => (
              <li key={l.href}><LocaleLink href={l.href}>{footerLabel(l.href, locale)}</LocaleLink></li>
            ))}
          </ul>
        </nav>
        <div className={styles.copyright}>
          <p className={styles.credit}>
            © 2026 {brand.name} <span aria-hidden="true">|</span> {t(locale, 'credit')}
          </p>
          <p className={styles.notice}>
            {brand.name} {t(locale, 'footerNotice')}
          </p>
        </div>
      </div>
    </footer>
  );
}
