'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import styles from './ui.module.css';

export function Pagination({ page, pages, total, pageSize, onChange, label = 'items' }: { page: number; pages: number; total: number; pageSize: number; onChange: (page: number) => void; label?: string }) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const windowStart = Math.max(1, Math.min(page - 2, pages - 4));
  const numbers = Array.from({ length: Math.min(5, pages) }, (_, i) => windowStart + i);
  return (
    <nav className={styles.pagination} aria-label="Pagination">
      <span>
        Showing <strong>{from}–{to}</strong> of <strong>{total}</strong> {label}
      </span>
      <div className={styles.pageButtons}>
        <button type="button" className={styles.pageButton} onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft size={15} aria-hidden />
        </button>
        {numbers.map((n) => (
          <button key={n} type="button" className={styles.pageButton} aria-current={n === page ? 'page' : undefined} onClick={() => onChange(n)}>
            {n}
          </button>
        ))}
        <button type="button" className={styles.pageButton} onClick={() => onChange(page + 1)} disabled={page >= pages} aria-label="Next page">
          <ChevronRight size={15} aria-hidden />
        </button>
      </div>
    </nav>
  );
}
