'use client';

import Link from 'next/link';
import { SearchBox } from '@/components/common/SearchBox';
import styles from './Header.module.css';

const SUGGESTIONS = ['Dhaka', 'cricket', 'exports', 'climate', 'theatre', 'Chattogram'];

/** Drop-down search panel; submits to the local /search results page. */
export function SearchPanel({ open, onClose, stuck }: { open: boolean; onClose: () => void; stuck: boolean }) {
  if (!open) return null;
  return (
    <div id="search-panel" className={`${styles.searchPanel} ${stuck ? styles.searchPanelFixed : ''}`} role="dialog" aria-label="Search">
      <div className="container">
        <div className={styles.searchInner}>
          <SearchBox autoFocus onSubmitted={onClose} />
          <p className={styles.searchHint}>
            Try:{' '}
            {SUGGESTIONS.map((s, i) => (
              <span key={s}>
                <Link href={`/search?q=${encodeURIComponent(s)}`} onClick={onClose}>{s}</Link>
                {i < SUGGESTIONS.length - 1 ? ', ' : ''}
              </span>
            ))}
          </p>
        </div>
      </div>
    </div>
  );
}
