import { brand } from '@/config/brand';
import { ArrowUp, Facebook, Instagram, Twitter, Youtube } from 'lucide-react';
import LocaleLink from '@/components/i18n/LocaleLink';
import { LanguageSwitch } from '@/components/i18n/LanguageSwitch';
import { getStaticPage } from '@/data/staticPages';
import { localizeStaticPage } from '@/i18n/content';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import styles from './Footer.module.css';

/** Intrinsic size of the large white wordmark (tnn-logo-light-2400.png); the 1200px file has the same ratio. */
const WORDMARK_W = 2400;
const WORDMARK_H = 470;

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

// The same profile URLs the previous footer used (brand.social); swap them in brand.ts once official accounts exist.
const social = [
  { label: 'Facebook', href: brand.social.facebook, Icon: Facebook },
  { label: 'YouTube', href: brand.social.youtube, Icon: Youtube },
  { label: 'Instagram', href: brand.social.instagram, Icon: Instagram },
  { label: 'X / Twitter', href: brand.social.x, Icon: Twitter },
];

function pageTitle(slug: string, locale: Locale): string {
  const page = getStaticPage(slug);
  return page ? localizeStaticPage(page, locale).title : slug;
}

/** Design D footer: charcoal, four link columns, an oversized white wordmark, then legal links. Server-rendered, no data queries. */
export function Footer({ locale = 'en' }: { locale?: Locale }) {
  const year = new Date().getFullYear();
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
              {social.map(({ label, href, Icon }) => (
                <li key={label}>
                  <a href={href} target="_blank" rel="noopener noreferrer" aria-label={t(locale, 'externalDemoLink', { label })}>
                    <Icon size={16} aria-hidden="true" className={styles.icon} />
                    <span>{label}</span>
                  </a>
                </li>
              ))}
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
            src={brand.logo.wordmarkLight}
            srcSet={`${brand.logo.wordmarkLight} 1200w, ${brand.logo.wordmarkLightLarge} 2400w`}
            sizes="(min-width: 1440px) 1200px, 92vw"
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
            <p className={styles.copyright}>© {year} {brand.name} <span aria-hidden="true">·</span> {t(locale, 'credit')}</p>
            <p className={styles.notice}>{brand.name} {t(locale, 'footerNotice')}</p>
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
