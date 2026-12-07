'use client';

import { ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import styles from './pages.module.css';

/** Returns to the previous page, falling back to a given href when there is no history. */
export function BackButton({ fallback = '/', label = 'Back' }: { fallback?: string; label?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={styles.back}
      onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}
    >
      <ArrowLeft size={16} aria-hidden="true" /> {label}
    </button>
  );
}
