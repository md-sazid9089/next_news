import { brand } from '@/config/brand';
import { ArrowUp, Facebook, Mail, Twitter } from 'lucide-react';
import type { PublicContact } from '@/config/contact';
import LocaleLink from '@/components/i18n/LocaleLink';
import { LanguageSwitch } from '@/components/i18n/LanguageSwitch';
import { getStaticPage } from '@/data/staticPages';
import { localizeStaticPage } from '@/i18n/content';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import styles from './Footer.module.css';

/** Intrinsic size of the dark-ink wordmark (tnn-logo-dark.png). */
const WORDMARK_W = 1200;
const WORDMARK_H = 236;

// Only routes that exist. Editorial Policy and Terms of Use have no page yet, so they are not linked.
const explore = [
  { key: 'latestNews', href: '/todays-news' },
  { key: 'footerBangladesh', href: '/news/bangladesh' },
  { key: 'footerWorld', href: '/news/world' },
  { key: 'footerPolitics', href: '/news/politics' },
  { key: 'footerBusiness', href: '/business' },
  { key: 'footerSports', href: '/sports' },
];
const publication = [
  { slug: 'about-us' },
  { slug: 'contact-us' },
  { slug: 'advertisement', key: 'footerAdvertise' },
  { slug: 'archive' },
];
const legal = ['privacy-policy', 'comment-policy'];

/** Only the official profiles configured in Settings; an empty value hides the link. */
const socialLinks = (c: PublicContact) => [
  { label: 'Facebook', href: c.facebook, Icon: Facebook },
  { label: 'X / Twitter', href: c.x, Icon: Twitter },
].filter((l) => l.href);

function pageTitle(slug: string, locale: Locale): string {
  const page = getStaticPage(slug);
  return page ? localizeStaticPage(page, locale).title : slug;
}

/** Footer: four link columns, the dark wordmark and tagline, then legal links. Server-rendered, no data queries. */
export function Footer({ locale = 'en', contact }: { locale?: Locale; contact: PublicContact }) {
  const isBn = locale === 'bn';
  return (
    <footer className={styles.footer}>
      <div className="container">
        <span className={styles.accent} aria-hidden="true" />
        <nav className={styles.columns} aria-label={t(locale, 'footerNav')}>
          <section className={styles.col}>
            <h2 className={styles.heading}>{t(locale, 'footerExplore')}</h2>
            <ul className={styles.list}>
              {explore.map((l) => (
                <li key={l.href}><LocaleLink href={l.href}>{t(locale, l.key)}</LocaleLink></li>
              ))}
            </ul>
          </section>
          <section className={styles.col}>
            <h2 className={styles.heading}>{t(locale, 'footerPublication')}</h2>
            <ul className={styles.list}>
              {publication.map((l) => (
                <li key={l.slug}><LocaleLink href={`/${l.slug}`}>{l.key ? t(locale, l.key) : pageTitle(l.slug, locale)}</LocaleLink></li>
              ))}
            </ul>
          </section>
          <section className={styles.col}>
            <h2 className={styles.heading}>{t(locale, 'footerSocial')}</h2>
            <ul className={styles.list}>
              {socialLinks(contact).map(({ label, href, Icon }) => (
                <li key={label}>
                  <a href={href} target="_blank" rel="noopener noreferrer" aria-label={t(locale, 'externalDemoLink', { label })}>
                    <Icon size={16} aria-hidden="true" className={styles.icon} />
                    <span>{label}</span>
                  </a>
                </li>
              ))}
              {contact.email && (
                <li>
                  <a href={`mailto:${contact.email}`}>
                    <Mail size={16} aria-hidden="true" className={styles.icon} />
                    <span>{contact.email}</span>
                  </a>
                </li>
              )}
            </ul>
          </section>
          <section className={`${styles.col} ${styles.utilities}`}>
            <h2 className={styles.heading}>{t(locale, 'footerUtilities')}</h2>
            <ul className={styles.list}>
              <li>
                <a href="#top" className={styles.backToTop}>
                  {t(locale, 'backToTop')} <ArrowUp size={16} aria-hidden="true" />
                </a>
              </li>
              <li className={styles.language}>
                <span aria-current="true" lang={locale}>{isBn ? 'বাংলা' : 'English'}</span>
                <span aria-hidden="true" className={styles.sep}>|</span>
                <LanguageSwitch />
              </li>
            </ul>
          </section>
        </nav>

        <div className={styles.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element -- static local brand asset with intrinsic size (no CLS). */}
          <img
            className={styles.wordmark}
            src={brand.logo.wordmarkDark}
            sizes="(max-width: 767px) 240px, 320px"
            width={WORDMARK_W}
            height={WORDMARK_H}
            alt={brand.name}
            loading="lazy"
            decoding="async"
          />
          <p className={styles.tagline}>{brand.tagline}</p>
        </div>

        <div className={styles.legal}>
          <div className={styles.legalText}>
            <p className={styles.copyright}>{t(locale, 'credit')}</p>
            <p className={styles.notice}>{t(locale, 'footerNotice')}</p>
          </div>
          <ul className={styles.legalLinks} aria-label={t(locale, 'footerLegal')}>
            {legal.map((slug) => (
              <li key={slug}><LocaleLink href={`/${slug}`}>{pageTitle(slug, locale)}</LocaleLink></li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
