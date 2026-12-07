'use client';

import { Maximize, Pause, Play, Volume2 } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import type { Article } from '@/types/article';
import { t } from '@/i18n/messages';
import styles from './pages.module.css';

function toSeconds(duration = '04:00') {
  const [m = '4', s = '0'] = duration.split(':');
  return Number(m) * 60 + Number(s);
}

/**
 * Video preview interface. No media is streamed: playback is simulated with a
 * progress bar so the controls can be demonstrated without external services.
 */
export function VideoPlayerDemo({ article }: { article: Article }) {
  const locale = article.locale ?? 'en';
  const total = toSeconds(article.duration);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setElapsed((e) => (e + 1 >= total ? (setPlaying(false), total) : e + 1)), 1000);
    return () => clearInterval(id);
  }, [playing, total]);

  const fmt = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  return (
    <figure className={styles.player}>
      <div className={styles.playerStage}>
        <Image src={article.image.src} alt={article.image.alt} fill sizes="(max-width: 1024px) 100vw, 736px" style={{ objectFit: 'cover', objectPosition: article.image.position }} priority />
        {!playing && (
          <button type="button" className={styles.playerBig} onClick={() => setPlaying(true)} aria-label={t(locale, 'playVideoPreview')}>
            <Play size={36} fill="#fff" />
          </button>
        )}
        {playing && <span className={styles.playerBadge}>{t(locale, 'demonstrationPlayback')}</span>}
      </div>
      <div className={styles.playerBar}>
        <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={t(locale, playing ? 'pause' : 'play')}>
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <span className={styles.playerTime}>{fmt(elapsed)} / {fmt(total)}</span>
        <input
          type="range"
          min={0}
          max={total}
          value={elapsed}
          onChange={(e) => setElapsed(Number(e.target.value))}
          aria-label={t(locale, 'seek')}
          className={styles.playerSeek}
        />
        <Volume2 size={18} aria-hidden="true" />
        <Maximize size={18} aria-hidden="true" />
      </div>
      <figcaption className={styles.caption}>{article.image.caption}</figcaption>
    </figure>
  );
}
