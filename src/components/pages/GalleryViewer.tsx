'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Image from 'next/image';
import { useCallback, useEffect, useState } from 'react';
import type { Gallery } from '@/types/article';
import styles from './pages.module.css';

/** Photo gallery with previous/next controls, thumbnails and arrow-key navigation. */
export function GalleryViewer({ gallery }: { gallery: Gallery }) {
  const [index, setIndex] = useState(0);
  const count = gallery.photos.length;
  const go = useCallback((n: number) => setIndex(((n % count) + count) % count), [count]);
  const photo = gallery.photos[index]!;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(index + 1);
      if (e.key === 'ArrowLeft') go(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, index]);

  return (
    <section className={styles.viewer} aria-roledescription="carousel" aria-label={gallery.title}>
      <div className={styles.viewerStage}>
        <Image key={photo.src + index} src={photo.src} alt={photo.alt} fill sizes="(max-width: 1024px) 100vw, 1000px" style={{ objectFit: 'contain' }} priority />
        <button type="button" className={`${styles.viewerNav} ${styles.viewerPrev}`} onClick={() => go(index - 1)} aria-label="Previous photo">
          <ChevronLeft size={28} />
        </button>
        <button type="button" className={`${styles.viewerNav} ${styles.viewerNext}`} onClick={() => go(index + 1)} aria-label="Next photo">
          <ChevronRight size={28} />
        </button>
        <span className={styles.viewerCount} aria-live="polite">{index + 1} / {count}</span>
      </div>
      <p className={styles.caption}>{photo.caption}</p>
      <ul className={styles.thumbs}>
        {gallery.photos.map((p, i) => (
          <li key={i}>
            <button type="button" onClick={() => go(i)} aria-label={`Show photo ${i + 1}`} aria-current={i === index} className={i === index ? styles.thumbActive : undefined}>
              <Image src={p.src} alt="" fill sizes="120px" style={{ objectFit: 'cover', objectPosition: p.position }} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
