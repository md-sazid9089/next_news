'use client';

import { Menu, Search, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { CompactNewsCard } from '@/components/news/CompactNewsCard';
import { LanguageSwitch } from '@/components/i18n/LanguageSwitch';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import type { Article } from '@/types/article';
import { HeaderSearch } from './HeaderSearch';
import { HeaderUtilities } from './HeaderUtilities';
import { Masthead } from './Masthead';
import { MobileNavigation } from './MobileNavigation';
import { Navigation } from './Navigation';
import { Wordmark } from './Wordmark';
import styles from './Header.module.css';

export function Header({ stories, locale }: { stories: Article[]; locale: Locale }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const pathname = usePathname();

  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMenuOpen(false);
    setSearchOpen(false);
  }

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

          <div className={`${styles.mobileBar} mobile-only`}>
            <Wordmark size="mobile" />
            <div className={styles.mobileActions}>
              <LanguageSwitch className={styles.utilityLink} />
              <button type="button" className={styles.iconButton} onClick={toggleSearch} aria-label={t(locale, searchOpen ? 'closeSearch' : 'openSearch')} aria-expanded={searchOpen} aria-controls="search-panel-mobile">
                <Search size={20} />
              </button>
              <button type="button" className={styles.iconButton} onClick={toggleMenu} aria-label={t(locale, menuOpen ? 'closeMenu' : 'openMenu')} aria-expanded={menuOpen} aria-controls="site-menu">
                {menuOpen ? <X size={24} strokeWidth={1.6} /> : <Menu size={24} />}
              </button>
            </div>
            {searchOpen && <HeaderSearch variant="mobile" onClose={() => setSearchOpen(false)} />}
          </div>
        </div>
      </header>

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
