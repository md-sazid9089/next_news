'use client';

import { Search, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useLocale } from '@/i18n/useLocale';
import { t } from '@/i18n/messages';
import styles from './HeaderSearch.module.css';

export function HeaderSearch({ onClose, variant }: { onClose: () => void; variant: 'desktop' | 'mobile' }) {
  const router = useRouter();
  const locale = useLocale();
  const [query, setQuery] = useState('');

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    if (!q) return;
    const prefix = locale === 'bn' ? '/bn' : '';
    router.push(`${prefix}/search?q=${encodeURIComponent(q)}`);
    onClose();
  };

  return (
    <form role="search" id={`search-panel-${variant}`} aria-label={t(locale, 'search')} className={`${styles.form} ${styles[variant]}`} onSubmit={onSubmit}>
      <label htmlFor={`header-search-${variant}`} className="visually-hidden">{t(locale, 'searchStories')}</label>
      <input
        id={`header-search-${variant}`}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t(locale, 'searchPlaceholder')}
        autoFocus
        autoComplete="off"
        className={styles.input}
      />
      <button type="button" className={styles.close} onClick={onClose} aria-label={t(locale, 'closeSearch')}>
        <X size={20} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <button type="submit" className={styles.submit} aria-label={t(locale, 'submitSearch')}>
        <Search size={18} strokeWidth={2.2} aria-hidden="true" />
      </button>
    </form>
  );
}
