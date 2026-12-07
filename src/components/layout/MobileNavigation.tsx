'use client';

import { useState } from 'react';
import LocaleLink from '@/components/i18n/LocaleLink';
import { localizedMainNavCategories } from '@/i18n/content';
import { getStaticPage } from '@/data/staticPages';
import { localizeStaticPage } from '@/i18n/content';
import { useLocale } from '@/i18n/useLocale';
import { formatLongDate } from '@/lib/edition';
import { t } from '@/i18n/messages';
import { footerLinks } from './footerLinks';
import styles from './MobileNavigation.module.css';

function Toggle({ open }: { open: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" className={styles.toggleIcon}>
      <circle cx="10" cy="10" r="10" fill="var(--color-headline)" />
      <path d={open ? 'M5.5 12l4.5-4.5 4.5 4.5' : 'M5.5 8l4.5 4.5L14.5 8'} fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function footerLabel(href: string, locale: ReturnType<typeof useLocale>): string {
  const page = getStaticPage(href.replace(/^\//, ''));
  return page ? localizeStaticPage(page, locale).title : href;
}

export function MobileNavigation({ open, onClose }: { open: boolean; onClose: () => void }) {
  const locale = useLocale();
  const categories = localizedMainNavCategories(locale);
  const [expanded, setExpanded] = useState<string | null>(null);
  if (!open) return null;

  return (
    <div id="site-menu" className={styles.panel} role="dialog" aria-modal="true" aria-label={t(locale, 'siteMenu')}>
      <div className="container">
        <div className={`${styles.mobileIntro} mobile-only`}>
          <p className={styles.date}>{formatLongDate(undefined, locale)}</p>
          <ul className={styles.quick}>
            <li><LocaleLink href="/e-paper" onClick={onClose}>{t(locale, 'ePaper')}</LocaleLink></li>
            <li><LocaleLink href="/todays-news" onClick={onClose}>{t(locale, 'todaysNews')}</LocaleLink></li>
          </ul>
        </div>

        <ul className={`${styles.grid} desktop-only`}>
          {categories.map((category) => (
            <li key={category.slug} className={styles.column}>
              <LocaleLink href={`/${category.slug}`} className={styles.columnTitle}>{category.name}</LocaleLink>
              <ul className={styles.subList}>
                {category.subcategories.map((sub) => (
                  <li key={sub.slug}><LocaleLink href={`/${category.slug}/${sub.slug}`}>{sub.name}</LocaleLink></li>
                ))}
              </ul>
            </li>
          ))}
        </ul>

        <ul className={`${styles.accordion} mobile-only`}>
          {categories.map((category) => {
            const isOpen = expanded === category.slug;
            return (
              <li key={category.slug} className={styles.accItem}>
                <LocaleLink href={`/${category.slug}`} className={styles.accTitle}>{category.name}</LocaleLink>
                <button
                  type="button"
                  className={styles.accToggle}
                  aria-expanded={isOpen}
                  aria-controls={`acc-${category.slug}`}
                  aria-label={t(locale, isOpen ? 'collapseSection' : 'expandSection', { name: category.name })}
                  onClick={() => setExpanded(isOpen ? null : category.slug)}
                >
                  <Toggle open={isOpen} />
                </button>
                <ul id={`acc-${category.slug}`} hidden={!isOpen} className={styles.accSub}>
                  {category.subcategories.map((sub) => (
                    <li key={sub.slug}><LocaleLink href={`/${category.slug}/${sub.slug}`}>{sub.name}</LocaleLink></li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>

        <ul className={styles.footerLinks}>
          {footerLinks.map((l) => (
            <li key={l.href}><LocaleLink href={l.href}>{footerLabel(l.href, locale)}</LocaleLink></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
