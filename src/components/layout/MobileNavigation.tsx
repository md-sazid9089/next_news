'use client';

import { CircleChevronDown, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { mainNavCategories } from '@/data/categories';
import { formatLongDate } from '@/lib/edition';
import { footerLinks } from './footerLinks';
import { HeaderUtilities } from './HeaderUtilities';
import styles from './MobileNavigation.module.css';

/**
 * Full-screen site menu. Desktop shows every section in a six-column grid
 * (as on the reference); tablet/mobile uses an accordion.
 */
export function MobileNavigation({ open, onClose, onSearch }: { open: boolean; onClose: () => void; onSearch: () => void }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  if (!open) return null;

  return (
    <div id="site-menu" className={styles.panel} role="dialog" aria-modal="true" aria-label="Site menu">
      {/* Desktop top bar */}
      <div className={`${styles.topBar} desktop-only`}>
        <div className="container">
          <div className={styles.topBarRow}>
            <button type="button" className={styles.icon} onClick={() => { onClose(); onSearch(); }} aria-label="Open search">
              <Search size={22} />
            </button>
            <HeaderUtilities onSearch={onSearch} onMenu={onClose} menuOpen searchOpen={false} linksOnly />
            <button type="button" className={styles.icon} onClick={onClose} aria-label="Close menu">
              <X size={26} strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </div>

      <div className={`container ${styles.body}`}>
        {/* Mobile intro */}
        <div className={`${styles.mobileIntro} mobile-only`}>
          <p className={styles.date}>{formatLongDate()}</p>
          <p className={styles.quick}>
            <Link href="/e-paper">E-paper</Link>
            <span aria-hidden="true" className={styles.sep} />
            <Link href="/todays-news">Today&apos;s News</Link>
          </p>
        </div>

        {/* Desktop grid */}
        <div className={`${styles.grid} desktop-only`}>
          {mainNavCategories.map((category) => (
            <div key={category.slug} className={styles.column}>
              <h2 className={styles.columnTitle}><Link href={`/${category.slug}`}>{category.name}</Link></h2>
              <ul className={styles.subList}>
                {category.subcategories.map((sub) => (
                  <li key={sub.slug}><Link href={`/${category.slug}/${sub.slug}`}>{sub.name}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Mobile accordion */}
        <ul className={`${styles.accordion} mobile-only`}>
          {mainNavCategories.map((category) => {
            const isOpen = expanded === category.slug;
            return (
              <li key={category.slug} className={styles.accItem}>
                <div className={styles.accRow}>
                  <Link href={`/${category.slug}`} className={styles.accTitle}>{category.name}</Link>
                  <button
                    type="button"
                    className={`${styles.accToggle} ${isOpen ? styles.accToggleOpen : ''}`}
                    aria-expanded={isOpen}
                    aria-controls={`acc-${category.slug}`}
                    aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${category.name}`}
                    onClick={() => setExpanded(isOpen ? null : category.slug)}
                  >
                    <CircleChevronDown size={24} fill="var(--color-headline)" color="#fff" strokeWidth={1.8} />
                  </button>
                </div>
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
