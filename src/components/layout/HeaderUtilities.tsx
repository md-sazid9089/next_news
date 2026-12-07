import { CircleUserRound, Search, X } from 'lucide-react';
import LocaleLink from '@/components/i18n/LocaleLink';
import { LanguageSwitch } from '@/components/i18n/LanguageSwitch';
import { useLocale } from '@/i18n/useLocale';
import { t } from '@/i18n/messages';
import styles from './Header.module.css';

interface Props {
  onSearch: () => void;
  onMenu: () => void;
  menuOpen: boolean;
  searchOpen: boolean;
  linksOnly?: boolean;
}

function BurgerGlyph() {
  return (
    <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true">
      <path d="M0 1h20M0 7h20M0 13h20" stroke="currentColor" strokeWidth="2" fill="none" />
    </svg>
  );
}

export function HeaderUtilities({ onSearch, onMenu, menuOpen, searchOpen, linksOnly }: Props) {
  const locale = useLocale();
  return (
    <div className={styles.utilities}>
      {!linksOnly && (
        <button
          type="button"
          className={`${styles.iconButton} ${styles.search}`}
          onClick={onSearch}
          aria-label={t(locale, searchOpen ? 'closeSearch' : 'openSearch')}
          aria-expanded={searchOpen}
          aria-controls="search-panel-desktop"
        >
          {searchOpen ? <X size={20} strokeWidth={1.8} /> : <Search size={18} strokeWidth={2.2} />}
        </button>
      )}
      <ul className={styles.utilityLinks}>
        <li><LanguageSwitch className={styles.utilityLink} /></li>
        <li><LocaleLink href="/e-paper" className={styles.utilityLink}>{t(locale, 'ePaper')}</LocaleLink></li>
        <li><LocaleLink href="/todays-news" className={styles.utilityLink}>{t(locale, 'todaysNews')}</LocaleLink></li>
        <li>
          <LocaleLink href="/account" className={styles.profileLink} aria-label={t(locale, 'accountDemo')}>
            <CircleUserRound size={20} strokeWidth={1.6} />
          </LocaleLink>
        </li>
      </ul>
      {!linksOnly && (
        <button
          type="button"
          className={`${styles.iconButton} ${styles.burger}`}
          onClick={onMenu}
          aria-label={t(locale, menuOpen ? 'closeMenu' : 'openMenu')}
          aria-expanded={menuOpen}
          aria-controls="site-menu"
        >
          {menuOpen ? <X size={22} strokeWidth={1.6} /> : <BurgerGlyph />}
        </button>
      )}
    </div>
  );
}
