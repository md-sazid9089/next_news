'use client';

import { Search, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import styles from './HeaderSearch.module.css';

/**
 * In-place search form. As on the reference it overlays the navigation row (desktop) or the header bar (mobile):
 * a 52px bordered input with a close control inside it and a 52x52 navy submit button. Searches the local dataset.
 */
export function HeaderSearch({ onClose, variant }: { onClose: () => void; variant: 'desktop' | 'mobile' }) {
  const router = useRouter();
  const [query, setQuery] = useState('');

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    if (!q) return;
    router.push(`/search?q=${encodeURIComponent(q)}`);
    onClose();
  };

  return (
    <form role="search" id={`search-panel-${variant}`} aria-label="Search" className={`${styles.form} ${styles[variant]}`} onSubmit={onSubmit}>
      <label htmlFor={`header-search-${variant}`} className="visually-hidden">Search stories</label>
      <input
        id={`header-search-${variant}`}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search the demo archive"
        autoFocus
        autoComplete="off"
        className={styles.input}
      />
      <button type="button" className={styles.close} onClick={onClose} aria-label="Close search">
        <X size={20} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <button type="submit" className={styles.submit} aria-label="Submit search">
        <Search size={18} strokeWidth={2.2} aria-hidden="true" />
      </button>
    </form>
  );
}
