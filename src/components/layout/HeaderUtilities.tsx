import { CircleUserRound, Menu, Search, X } from 'lucide-react';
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

/** Search, Bangla edition, E-paper, Today's News, profile and hamburger controls. */
export function HeaderUtilities({ onSearch, onMenu, menuOpen, searchOpen, linksOnly }: Props) {
  return (
    <div className={styles.utilities}>
      {!linksOnly && (
        <button
          type="button"
          className={styles.iconButton}
          onClick={onSearch}
          aria-label={searchOpen ? 'Close search' : 'Open search'}
          aria-expanded={searchOpen}
          aria-controls="search-panel"
        >
          {searchOpen ? <X size={24} strokeWidth={1.8} /> : <Search size={22} strokeWidth={2} />}
        </button>
      )}
      <ul className={styles.utilityLinks}>
        <li><Link href="/bangla" lang="bn" className={styles.utilityLink}>বাংলা</Link></li>
        <li><Link href="/e-paper" className={styles.utilityLink}>E-paper</Link></li>
        <li><Link href="/todays-news" className={styles.utilityLink}>Today&apos;s News</Link></li>
        <li>
          <Link href="/account" className={styles.iconButton} aria-label="Account (demonstration only)">
            <CircleUserRound size={22} strokeWidth={1.6} />
          </Link>
        </li>
      </ul>
      {!linksOnly && (
        <button
          type="button"
          className={styles.iconButton}
          onClick={onMenu}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls="site-menu"
        >
          {menuOpen ? <X size={26} strokeWidth={1.6} /> : <Menu size={26} strokeWidth={1.8} />}
        </button>
      )}
    </div>
  );
}
