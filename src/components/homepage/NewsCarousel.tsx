'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { StandardNewsCard } from '@/components/news/StandardNewsCard';
import type { Article } from '@/types/article';
import styles from './NewsCarousel.module.css';

/**
 * Secondary story slider under the lead. Two slides per page on desktop
 * (1.5 on narrow screens), dot pagination and previous/next controls, with
 * keyboard and swipe support.
 */
export function NewsCarousel({ articles }: { articles: Article[] }) {
  const perPage = 2;
  const pages = Math.ceil(articles.length / perPage);
  const [page, setPage] = useState(0);
  const touchX = useRef<number | null>(null);
  const viewport = useRef<HTMLDivElement>(null);

  const go = (next: number) => setPage(((next % pages) + pages) % pages);

  // Keep focus inside visible slides: move focused link's page into view.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onFocus = (e: FocusEvent) => {
      const slide = (e.target as HTMLElement).closest<HTMLElement>('[data-index]');
      if (slide) setPage(Math.floor(Number(slide.dataset.index) / perPage));
      el.scrollLeft = 0;
    };
    el.addEventListener('focusin', onFocus);
    return () => el.removeEventListener('focusin', onFocus);
  }, []);

  return (
    <section
      className={styles.carousel}
      aria-roledescription="carousel"
      aria-label="More top stories"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(page + 1);
        if (e.key === 'ArrowLeft') go(page - 1);
      }}
    >
      <div
        ref={viewport}
        className={styles.viewport}
        onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = (e.changedTouches[0]?.clientX ?? 0) - touchX.current;
          if (Math.abs(dx) > 40) go(page + (dx < 0 ? 1 : -1));
          touchX.current = null;
        }}
      >
        <div className={styles.track} style={{ ['--page' as string]: page }} aria-live="polite">
          {articles.map((article, index) => (
            <div
              key={article.id}
              data-index={index}
              className={styles.slide}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${articles.length}`}
            >
              <StandardNewsCard article={article} aspect="4 / 3" titleSize={20} sizes="(max-width: 1024px) 60vw, 15vw" as="h5" />
            </div>
          ))}
        </div>
      </div>
      <div className={styles.controls}>
        <div className={styles.dots} role="tablist" aria-label="Choose slide page">
          {Array.from({ length: pages }, (_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === page}
              aria-label={`Show stories ${i * perPage + 1}–${Math.min(articles.length, i * perPage + perPage)}`}
              className={`${styles.dot} ${i === page ? styles.dotActive : ''}`}
              onClick={() => go(i)}
            />
          ))}
        </div>
        <div className={styles.arrows}>
          <button type="button" className={styles.arrow} onClick={() => go(page - 1)} aria-label="Previous stories">
            <ChevronLeft size={14} strokeWidth={3} />
          </button>
          <button type="button" className={styles.arrow} onClick={() => go(page + 1)} aria-label="Next stories">
            <ChevronRight size={14} strokeWidth={3} />
          </button>
        </div>
      </div>
    </section>
  );
}
