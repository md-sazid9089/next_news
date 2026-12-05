import { CircleUserRound, Search, X } from 'lucide-react';
import Link from 'next/link';
import styles from './Header.module.css';

interface Props {
  onSearch: () => void;
  onMenu: () => void;
  menuOpen: boolean;
  searchOpen: boolean;
  /** Hide the search/menu controls, used by the open-menu top bar. */
  linksOnly?: boolean;
}

/** Three-bar hamburger glyph (measured 20x14). */
function BurgerGlyph() {
  return (
    <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true">
      <path d="M0 1h20M0 7h20M0 13h20" stroke="currentColor" strokeWidth="2" fill="none" />
    </svg>
  );
}

/** Search, Bangla edition, E-paper, Today's News, profile and hamburger controls. */
export function HeaderUtilities({ onSearch, onMenu, menuOpen, searchOpen, linksOnly }: Props) {
  return (
    <div className={styles.utilities}>
      {!linksOnly && (
        <button
          type="button"
          className={`${styles.iconButton} ${styles.search}`}
          onClick={onSearch}
          aria-label={searchOpen ? 'Close search' : 'Open search'}
          aria-expanded={searchOpen}
          aria-controls="search-panel-desktop"
        >
          {searchOpen ? <X size={20} strokeWidth={1.8} /> : <Search size={18} strokeWidth={2.2} />}
        </button>
      )}
      <ul className={styles.utilityLinks}>
        <li><Link href="/bangla" lang="bn" className={styles.utilityLink}>বাংলা</Link></li>
        <li><Link href="/e-paper" className={styles.utilityLink}>E-paper</Link></li>
        <li><Link href="/todays-news" className={styles.utilityLink}>Today’s News</Link></li>
        <li>
          <Link href="/account" className={styles.profileLink} aria-label="Account (demonstration only)">
            <CircleUserRound size={20} strokeWidth={1.6} />
          </Link>
        </li>
      </ul>
      {!linksOnly && (
        <button
          type="button"
          className={`${styles.iconButton} ${styles.burger}`}
          onClick={onMenu}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls="site-menu"
        >
          {menuOpen ? <X size={22} strokeWidth={1.6} /> : <BurgerGlyph />}
        </button>
      )}
    </div>
  );
}
