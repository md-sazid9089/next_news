'use client';

import { Menu, Search, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CompactNewsCard } from '@/components/news/CompactNewsCard';
import type { Article } from '@/types/article';
import { HeaderUtilities } from './HeaderUtilities';
import { Masthead } from './Masthead';
import { MobileNavigation } from './MobileNavigation';
import { Navigation } from './Navigation';
import { SearchPanel } from './SearchPanel';
import { Wordmark } from './Wordmark';
import styles from './Header.module.css';

export function Header({ stories }: { stories: Article[] }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [stuck, setStuck] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  // Close overlays on route change (state adjusted during render, per React docs).
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMenuOpen(false);
    setSearchOpen(false);
  }

  // Desktop: reveal the compact sticky bar once the main nav row scrolls away.
  useEffect(() => {
    const target = navRef.current;
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => setStuck(!entry!.isIntersecting && entry!.boundingClientRect.top < 0), {
      threshold: 0,
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  // Lock body scroll while the full-screen menu is open; Escape closes overlays.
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
            <Masthead />
            <div className={styles.stories}>
              {stories.map((story) => (
                <div key={story.id} className={styles.story}>
                  <CompactNewsCard article={story} />
                </div>
              ))}
            </div>
          </div>

          {/* Mobile / tablet bar */}
          <div className={`${styles.mobileBar} mobile-only`}>
            <Wordmark size="mobile" />
            <div className={styles.mobileActions}>
              <Link href="/bangla" lang="bn" className={styles.utilityLink}>বাংলা</Link>
              <button type="button" className={styles.iconButton} onClick={toggleSearch} aria-label={searchOpen ? 'Close search' : 'Open search'} aria-expanded={searchOpen} aria-controls="search-panel">
                {searchOpen ? <X size={22} /> : <Search size={20} />}
              </button>
              <button type="button" className={styles.iconButton} onClick={toggleMenu} aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls="site-menu">
                {menuOpen ? <X size={24} strokeWidth={1.6} /> : <Menu size={24} />}
              </button>
            </div>
          </div>

          {/* Desktop navigation row */}
          <div ref={navRef} className={`${styles.navRow} desktop-only`}>
            <Navigation />
            <HeaderUtilities onSearch={toggleSearch} onMenu={toggleMenu} menuOpen={menuOpen} searchOpen={searchOpen} />
          </div>
        </div>
      </header>

      {/* Compact sticky navigation (desktop, after scrolling) */}
      <div className={`${styles.sticky} ${stuck && !menuOpen ? styles.stickyVisible : ''} desktop-only`} aria-hidden={!stuck}>
        <div className="container">
          <div className={styles.stickyRow}>
            <Navigation compact />
            <HeaderUtilities onSearch={toggleSearch} onMenu={toggleMenu} menuOpen={menuOpen} searchOpen={searchOpen} />
          </div>
        </div>
      </div>

      <SearchPanel open={searchOpen} onClose={() => setSearchOpen(false)} stuck={stuck} />
      <MobileNavigation open={menuOpen} onClose={() => setMenuOpen(false)} onSearch={toggleSearch} />
    </>
  );
}
