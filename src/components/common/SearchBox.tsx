'use client';

import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { t } from '@/i18n/messages';
import { useLocale } from '@/i18n/useLocale';
import styles from './SearchBox.module.css';

interface Props {
  initialQuery?: string;
  autoFocus?: boolean;
  onSubmitted?: () => void;
  id?: string;
}

/** Keyword search over the local article dataset; navigates to /search. */
export function SearchBox({ initialQuery = '', autoFocus, onSubmitted, id = 'site-search' }: Props) {
  const router = useRouter();
  const locale = useLocale();
  const [query, setQuery] = useState(initialQuery);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    if (!q) return;
    router.push(`${locale === 'bn' ? '/bn' : ''}/search?q=${encodeURIComponent(q)}`);
    onSubmitted?.();
  };

  return (
    <form role="search" className={styles.form} onSubmit={onSubmit}>
      <label htmlFor={id} className="visually-hidden">{t(locale, 'searchArticles')}</label>
      <input
        id={id}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t(locale, 'search')}
        autoFocus={autoFocus}
        className={styles.input}
        autoComplete="off"
      />
      <button type="submit" className={styles.button} aria-label={t(locale, 'submitSearch')}>
        <Search size={20} aria-hidden="true" />
      </button>
    </form>
  );
}
