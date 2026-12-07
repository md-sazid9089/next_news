'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { StandardNewsCard } from '@/components/news/StandardNewsCard';
import { localizeDigits } from '@/i18n/format';
import { t } from '@/i18n/messages';
import { useLocale } from '@/i18n/useLocale';
import type { Article } from '@/types/article';
import styles from './NewsCarousel.module.css';

/**
 * Secondary story slider under the lead. Matches the reference behaviour (verified on the live page):
 * five slides shown two at a time, one slide per click, a 0.3s cubic-bezier(0.4,0,0.2,1) transition,
 * infinite wrap-around, no autoplay, and one dot per slide marking the first visible slide.
 * Infinite looping uses three copies of the slides and a silent jump back to the middle copy.
 */
export function NewsCarousel({ articles }: { articles: Article[] }) {
  const locale = useLocale();
  const n = articles.length;
  const copies = 3;
  const [pos, setPos] = useState(n); // index into the tripled track; the middle copy starts at n
  const [animate, setAnimate] = useState(true);
  const touchX = useRef<number | null>(null);
  const active = ((pos % n) + n) % n;

  const move = (to: number) => {
    setAnimate(true);
    setPos(to);
  };
  const next = () => move(pos + 1);
  const prev = () => move(pos - 1);
  const goTo = (i: number) => move(n + i);

  // After the slide animation ends on a cloned copy, jump (without animating) to the equivalent middle slide.
  const onTransitionEnd = (e: React.TransitionEvent) => {
    if (e.propertyName !== 'transform') return;
    if (pos >= 2 * n || pos < n) {
      setAnimate(false);
      setPos(n + active);
    }
  };

  const slides = Array.from({ length: copies }, (_, c) => articles.map((a, i) => ({ a, i, key: `${c}-${a.id}`, index: c * n + i }))).flat();

  return (
    <section
      className={styles.carousel}
      aria-roledescription="carousel"
      aria-label={t(locale, 'moreTopStories')}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') next();
        if (e.key === 'ArrowLeft') prev();
      }}
    >
      <div
        className={styles.viewport}
        onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = (e.changedTouches[0]?.clientX ?? 0) - touchX.current;
          if (Math.abs(dx) > 40) (dx < 0 ? next : prev)();
          touchX.current = null;
        }}
      >
        <div
          className={`${styles.track} ${animate ? styles.animate : ''}`}
          data-track
          style={{ ['--pos' as string]: pos, ['--count' as string]: n * copies }}
          onTransitionEnd={onTransitionEnd}
        >
          {slides.map(({ a, i, key, index }) => {
            const middleCopy = index >= n && index < 2 * n;
            return (
              <div
                key={key}
                className={`${styles.slide} ${index === pos + 1 ? styles.second : ''}`}
                role="group"
                aria-roledescription="slide"
                aria-label={t(locale, 'slideOf', { n: localizeDigits(i + 1, locale), total: localizeDigits(n, locale) })}
                aria-hidden={!middleCopy || undefined}
                inert={!middleCopy || undefined}
              >
                <StandardNewsCard article={a} aspect="4 / 3" titleSize={20} sizes="(max-width: 1024px) 60vw, 15vw" as="h5" />
              </div>
            );
          })}
        </div>
      </div>
      <div className={styles.controls}>
        <div className={styles.dots}>
          {articles.map((a, i) => (
            <button
              key={a.id}
              type="button"
              aria-label={t(locale, 'goToSlide', { n: localizeDigits(i + 1, locale) })}
              aria-current={i === active ? 'true' : undefined}
              className={`${styles.dot} ${i === active ? styles.dotActive : ''}`}
              onClick={() => goTo(i)}
            />
          ))}
        </div>
        <div className={styles.arrows}>
          <button type="button" className={styles.arrow} onClick={prev} aria-label={t(locale, 'previousNews')}>
            <ChevronLeft size={14} strokeWidth={3} />
          </button>
          <button type="button" className={styles.arrow} onClick={next} aria-label={t(locale, 'nextNews')}>
            <ChevronRight size={14} strokeWidth={3} />
          </button>
        </div>
      </div>
    </section>
  );
}
