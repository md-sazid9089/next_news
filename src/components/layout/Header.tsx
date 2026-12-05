'use client';

import { Menu, Search, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { CompactNewsCard } from '@/components/news/CompactNewsCard';
import type { Article } from '@/types/article';
import { HeaderSearch } from './HeaderSearch';
import { HeaderUtilities } from './HeaderUtilities';
import { Masthead } from './Masthead';
import { MobileNavigation } from './MobileNavigation';
import { Navigation } from './Navigation';
import { Wordmark } from './Wordmark';
import styles from './Header.module.css';

/**
 * Masthead + sticky navigation row. Structure follows the reference: the nav row is its own sticky bar
 * (z-index 21) that becomes fixed while the menu is open; search replaces the row/bar in place.
 */
export function Header({ stories }: { stories: Article[] }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const pathname = usePathname();

  // Close overlays on route change (state adjusted during render, per React docs).
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMenuOpen(false);
    setSearchOpen(false);
  }

  // Lock body scroll while the menu is open; Escape closes overlays.
  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  const toggleMenu = useCallback(() => {
    setSearchOpen(false);
    setMenuOpen((v) => !v);
  }, []);
  const toggleSearch = useCallback(() => {
    setMenuOpen(false);
    setSearchOpen((v) => !v);
  }, []);

  return (
    <>
      <header className={styles.header}>
        <div className="container">
          {/* Desktop masthead row */}
          <div className={`${styles.top} desktop-only`}>
            <div className={styles.logoBlock}><Masthead /></div>
            <div className={styles.stories}>
              {stories.map((story) => (
                <div key={story.id} className={styles.story}>
                  <CompactNewsCard article={story} />
                </div>
              ))}
            </div>
          </div>

          {/* Mobile / tablet bar (73px, sticky) */}
          <div className={`${styles.mobileBar} mobile-only`}>
            <Wordmark size="mobile" />
            <div className={styles.mobileActions}>
              <Link href="/bangla" lang="bn" className={styles.utilityLink}>বাংলা</Link>
              <button type="button" className={styles.iconButton} onClick={toggleSearch} aria-label="Open search" aria-expanded={searchOpen} aria-controls="search-panel-mobile">
                <Search size={20} />
              </button>
              <button type="button" className={styles.iconButton} onClick={toggleMenu} aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls="site-menu">
                {menuOpen ? <X size={24} strokeWidth={1.6} /> : <Menu size={24} />}
              </button>
            </div>
            {searchOpen && <HeaderSearch variant="mobile" onClose={() => setSearchOpen(false)} />}
          </div>
        </div>
      </header>

      {/* Sticky navigation row (desktop); fixed with a spacer while the menu is open */}
      {menuOpen && <div className={`${styles.navSpacer} desktop-only`} aria-hidden="true" />}
      <div className={`${styles.navWrap} ${menuOpen ? styles.navFixed : ''} desktop-only`}>
        <div className="container">
          <div className={styles.navRow}>
            <Navigation />
            <HeaderUtilities onSearch={toggleSearch} onMenu={toggleMenu} menuOpen={menuOpen} searchOpen={searchOpen} />
            {searchOpen && <HeaderSearch variant="desktop" onClose={() => setSearchOpen(false)} />}
          </div>
        </div>
      </div>

      <MobileNavigation open={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  );
}
