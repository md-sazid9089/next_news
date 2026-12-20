'use client';

import { useEffect, useRef, useState } from 'react';
import type { Locale } from '@/i18n/config';
import { trackPlayback } from '@/components/analytics/Tracker';
import styles from './VideoAd.module.css';

type Player = {
  mute(): void;
  playVideo(): void;
  pauseVideo(): void;
  destroy(): void;
  getIframe(): HTMLIFrameElement;
};
type Api = { Player: new (node: HTMLElement, options: {
  videoId: string;
  playerVars: Record<string, number | string>;
  events: {
    onReady(): void;
    onStateChange(event: { data: number }): void;
    onError(): void;
    onAutoplayBlocked(): void;
  };
}) => Player };
type YouTubeWindow = Window & { YT?: Api; onYouTubeIframeAPIReady?: () => void };
let loading: Promise<Api> | undefined;
let playing: Player | undefined;

function youtube(): Promise<Api> {
  const w = window as YouTubeWindow;
  if (w.YT?.Player) return Promise.resolve(w.YT);
  if (!loading) {
    loading = new Promise<Api>((resolve, reject) => {
      const script = document.createElement('script');
      const previous = w.onYouTubeIframeAPIReady;
      const timeout = window.setTimeout(fail, 15000);
      function fail() {
        clearTimeout(timeout);
        script.remove();
        loading = undefined;
        w.onYouTubeIframeAPIReady = previous;
        reject(new Error('Player unavailable'));
      }
      w.onYouTubeIframeAPIReady = () => {
        clearTimeout(timeout);
        if (w.YT?.Player) resolve(w.YT);
        else fail();
        previous?.();
      };
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = fail;
      document.head.append(script);
    });
  }
  return loading;
}

interface Props {
  videoId: string;
  campaignId?: string;
  advertiser: string;
  cta: string;
  href: string;
  premium: boolean;
  locale: Locale;
  sponsored: boolean;
}

function PlayerFrame({ videoId, campaignId, title, locale }: Pick<Props, 'videoId' | 'campaignId' | 'locale'> & { title: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const host = frame.current;
    if (!host || !campaignId) return;
    let player: Player | undefined;
    let visible = false;
    let ready = false;
    let started = false;
    let disposed = false;
    let attempted = false;
    let lastState = -1;
    let timer: number | undefined;
    const release = () => { if (playing === player) playing = undefined; };
    const fail = () => {
      if (disposed) return;
      disposed = true;
      clearTimeout(timer);
      release();
      trackPlayback(campaignId, 'video_error');
      setFailed(true);
    };
    const sync = () => {
      if (!ready || !player || disposed) return;
      if (!visible || document.hidden) {
        if (playing === player || lastState === 1 || lastState === 3) player.pauseVideo();
        release();
      } else if (!attempted && !playing && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        attempted = true;
        playing = player;
        player.mute();
        player.playVideo();
      }
    };
    const load = async () => {
      started = true;
      try {
        const api = await youtube();
        if (disposed) return;
        timer = window.setTimeout(fail, 15000);
        player = new api.Player(host.appendChild(document.createElement('div')), {
          videoId,
          playerVars: { playsinline: 1, origin: window.location.origin, hl: locale },
          events: {
            onReady() {
              if (disposed || !player) return;
              clearTimeout(timer);
              player.getIframe().title = title;
              ready = true;
              sync();
            },
            onAutoplayBlocked: release,
            onError: fail,
            onStateChange({ data }) {
              if (disposed || !player || lastState === data) return;
              lastState = data;
              if (data === 1) {
                attempted = true;
                if (!visible || document.hidden) { player.pauseVideo(); return; }
                if (playing && playing !== player) playing.pauseVideo();
                playing = player;
                trackPlayback(campaignId, 'play');
              } else if (data === 0 || data === 2) {
                release();
                trackPlayback(campaignId, data === 0 ? 'complete' : 'pause');
              }
            },
          },
        });
      } catch { fail(); }
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry || disposed) return;
      visible = entry.intersectionRatio >= 0.51;
      if (entry.isIntersecting && !started) void load();
      sync();
    }, { threshold: [0, 0.51] });
    observer.observe(host);
    document.addEventListener('visibilitychange', sync);
    return () => {
      disposed = true;
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
      release();
      player?.destroy();
    };
  }, [campaignId, videoId, locale, title, failed]);

  if (failed) return <div className={styles.frame} role="status">{locale === 'bn' ? 'ভিডিওটি এখন দেখা যাচ্ছে না।' : 'Video unavailable.'}</div>;
  // A plain iframe keeps third-party scripts out of the private console and excludes previews from reporting.
  if (!campaignId) return <div className={styles.frame}><iframe title={title} src={'https://www.youtube.com/embed/' + videoId} referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /></div>;
  return <div ref={frame} className={styles.frame} />;
}

export function VideoAd({ videoId, campaignId, advertiser, cta, href, premium, locale, sponsored }: Props) {
  const bn = locale === 'bn';
  const label = sponsored ? (bn ? 'স্পনসরড' : 'Sponsored') : (bn ? 'বিজ্ঞাপন' : 'Advertisement');
  return (
    <aside className={premium ? styles.premium : styles.standard} aria-label={label} data-campaign={campaignId}>
      <div>
        <div className={styles.label}>{label}</div>
        <PlayerFrame key={videoId} videoId={videoId} campaignId={campaignId} locale={locale} title={label + ' · ' + advertiser} />
      </div>
      <div className={styles.details}>
        <strong>{advertiser}</strong>
        <a href={href || undefined} target="_blank" rel="sponsored noopener noreferrer">{cta || (bn ? 'আরও জানুন' : 'Learn more')}</a>
      </div>
    </aside>
  );
}
