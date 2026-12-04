'use client';

import Link from 'next/link';
import { useState } from 'react';
import { mainNavCategories } from '@/data/categories';
import { formatLongDate } from '@/lib/edition';
import { footerLinks } from './footerLinks';
import styles from './MobileNavigation.module.css';

/** Navy filled circle with a white chevron (20x20); points up when the section is open. */
function Toggle({ open }: { open: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" className={styles.toggleIcon}>
      <circle cx="10" cy="10" r="10" fill="var(--color-headline)" />
      <path d={open ? 'M5.5 12l4.5-4.5 4.5 4.5' : 'M5.5 8l4.5 4.5L14.5 8'} fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Full-screen site menu. Measured on the reference: a fixed white panel (top 51px desktop / 73px mobile, 40px top
 * padding, no transition). Desktop shows all sections in a six-column grid; mobile shows an accordion.
 */
export function MobileNavigation({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  if (!open) return null;

  return (
    <div id="site-menu" className={styles.panel} role="dialog" aria-modal="true" aria-label="Site menu">
      <div className="container">
        {/* Mobile intro: date and quick links */}
        <div className={`${styles.mobileIntro} mobile-only`}>
          <p className={styles.date}>{formatLongDate()}</p>
          <ul className={styles.quick}>
            <li><Link href="/e-paper" onClick={onClose}>E-paper</Link></li>
            <li><Link href="/todays-news" onClick={onClose}>Today’s News</Link></li>
          </ul>
        </div>

        {/* Desktop grid */}
        <ul className={`${styles.grid} desktop-only`}>
          {mainNavCategories.map((category) => (
            <li key={category.slug} className={styles.column}>
              <Link href={`/${category.slug}`} className={styles.columnTitle}>{category.name}</Link>
              <ul className={styles.subList}>
                {category.subcategories.map((sub) => (
                  <li key={sub.slug}><Link href={`/${category.slug}/${sub.slug}`}>{sub.name}</Link></li>
                ))}
              </ul>
            </li>
          ))}
        </ul>

        {/* Mobile accordion */}
        <ul className={`${styles.accordion} mobile-only`}>
          {mainNavCategories.map((category) => {
            const isOpen = expanded === category.slug;
            return (
              <li key={category.slug} className={styles.accItem}>
                <Link href={`/${category.slug}`} className={styles.accTitle}>{category.name}</Link>
                <button
                  type="button"
                  className={styles.accToggle}
                  aria-expanded={isOpen}
                  aria-controls={`acc-${category.slug}`}
                  aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${category.name}`}
                  onClick={() => setExpanded(isOpen ? null : category.slug)}
                >
                  <Toggle open={isOpen} />
                </button>
                <ul id={`acc-${category.slug}`} hidden={!isOpen} className={styles.accSub}>
                  {category.subcategories.map((sub) => (
                    <li key={sub.slug}><Link href={`/${category.slug}/${sub.slug}`}>{sub.name}</Link></li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>

        <ul className={styles.footerLinks}>
          {footerLinks.map((l) => (
            <li key={l.href}><Link href={l.href}>{l.label}</Link></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
