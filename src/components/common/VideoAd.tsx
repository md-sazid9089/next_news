'use client';

import { useEffect, useRef, useState } from 'react';
import type { Locale } from '@/i18n/config';
import type { VideoSource } from '@/lib/videoAds';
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
/** Players waiting for their turn: YouTube allows only one autoplaying player on a page. */
const waiting = new Set<() => void>();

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
  source: VideoSource;
  /** Shown when the video cannot play; MP4 campaigns always have one. */
  fallback?: string;
  campaignId?: string;
  advertiser: string;
  cta: string;
  href: string;
  premium: boolean;
  locale: Locale;
  sponsored: boolean;
}

/** The campaign's own image, or a short message when there is none or it cannot load either. */
function Fallback({ src, title, locale }: { src?: string; title: string; locale: Locale }) {
  const [broken, setBroken] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element -- the address is already a sized, optimised variant
  if (src && !broken) return <div className={styles.frame}><img src={src} alt={title} onError={() => setBroken(true)} /></div>;
  return <div className={styles.frame} role="status">{locale === 'bn' ? 'ভিডিওটি এখন দেখা যাচ্ছে না।' : 'Video unavailable.'}</div>;
}

type FrameProps = Pick<Props, 'campaignId' | 'fallback' | 'locale'> & { title: string };

/**
 * An MP4 shown like an animated banner: silent, looping, inline and without any controls. It loads only when it is
 * about to be seen, runs only while it is on screen, and stays a still image for readers who prefer reduced motion.
 */
function NativeFrame({ url, campaignId, fallback, title, locale }: FrameProps & { url: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const track = (event: Parameters<typeof trackPlayback>[1]) => { if (campaignId) trackPlayback(campaignId, event); };
    let visible = false;
    let running = false;
    let completed = false;
    let last = 0;
    let timer: number | undefined;
    const fail = () => {
      clearTimeout(timer);
      track('video_error');
      setFailed(true);
    };
    const watch = () => {
      clearTimeout(timer);
      timer = window.setTimeout(fail, 15000);
    };
    const sync = () => {
      if (!visible || document.hidden) {
        clearTimeout(timer);
        video.pause();
      } else if (video.paused && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        if (!video.src) video.src = url;
        // React does not write the muted attribute, and phones refuse to start a video that is not muted.
        video.muted = true;
        watch();
        // A browser that refuses autoplay (iPhone low-power mode) keeps showing the poster until the next visit.
        video.play().catch((error: Error) => { if (error.name === 'NotAllowedError') clearTimeout(timer); });
      }
    };
    const onPlaying = () => {
      clearTimeout(timer);
      if (!running) track('play');
      running = true;
    };
    const onPause = () => {
      if (running) track('pause');
      running = false;
    };
    const onWaiting = () => { if (!video.paused) watch(); };
    // A looping video never fires "ended". One completion is reported per page view, not one per loop.
    const onTime = () => {
      if (!completed && last - video.currentTime > video.duration / 2) {
        completed = true;
        track('complete');
      }
      last = video.currentTime;
    };
    const near = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      if (fallback) video.poster = fallback;
      near.disconnect();
    }, { rootMargin: '300px' });
    const onScreen = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1]!.intersectionRatio >= 0.25;
      sync();
    }, { threshold: [0, 0.25] });
    near.observe(video);
    onScreen.observe(video);
    const events = { playing: onPlaying, pause: onPause, waiting: onWaiting, timeupdate: onTime, error: fail };
    for (const [name, handler] of Object.entries(events)) video.addEventListener(name, handler);
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearTimeout(timer);
      near.disconnect();
      onScreen.disconnect();
      for (const [name, handler] of Object.entries(events)) video.removeEventListener(name, handler);
      document.removeEventListener('visibilitychange', sync);
      // Stops the download of a video whose page was left.
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [url, campaignId, fallback]);

  if (failed) return <Fallback src={fallback} title={title} locale={locale} />;
  return (
    <div className={styles.frame}>
      <video ref={ref} muted loop playsInline preload="none" disablePictureInPicture disableRemotePlayback
        controlsList="nodownload nofullscreen noremoteplayback" aria-label={title} />
    </div>
  );
}

function YouTubeFrame({ videoId, campaignId, fallback, title, locale }: FrameProps & { videoId: string }) {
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
    // Paused by the reader, or autoplay refused: never started again on their behalf.
    let held = false;
    let ownPause = false;
    let running = false;
    let completed = false;
    let lastState = -1;
    let timer: number | undefined;
    const release = () => {
      if (!player || playing !== player) return;
      playing = undefined;
      for (const next of waiting) next();
    };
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
        if (playing === player || lastState === 1 || lastState === 3) {
          ownPause = true;
          player.pauseVideo();
        }
        release();
      } else if (!held && !playing && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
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
          // YouTube's own loop setting needs a playlist, which adds previous and next buttons: onStateChange restarts instead.
          // Documented parameters only. YouTube's title and logo cannot be switched off, and covering them is not allowed.
          playerVars: {
            playsinline: 1, controls: 0, fs: 0, rel: 0, iv_load_policy: 3,
            origin: window.location.origin, hl: locale,
          },
          events: {
            onReady() {
              if (disposed || !player) return;
              clearTimeout(timer);
              player.getIframe().title = title;
              ready = true;
              sync();
            },
            onAutoplayBlocked() { held = true; release(); },
            onError: fail,
            onStateChange({ data }) {
              if (disposed || !player || lastState === data) return;
              lastState = data;
              if (data === 1) {
                held = false;
                if (!visible || document.hidden) { ownPause = true; player.pauseVideo(); return; }
                ownPause = false;
                if (playing && playing !== player) playing.pauseVideo();
                playing = player;
                if (!running) trackPlayback(campaignId, 'play');
                running = true;
              } else if (data === 0) {
                // Looping: keep the turn and start over. One completion is reported per page view.
                if (!completed) trackPlayback(campaignId, 'complete');
                completed = true;
                player.playVideo();
              } else if (data === 2) {
                if (!ownPause) held = true;
                if (running) trackPlayback(campaignId, 'pause');
                running = false;
                release();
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
    waiting.add(sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      disposed = true;
      waiting.delete(sync);
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
      release();
      player?.destroy();
    };
  }, [campaignId, videoId, locale, title, failed]);

  if (failed) return <Fallback src={fallback} title={title} locale={locale} />;
  // A plain iframe keeps third-party scripts out of the private console and excludes previews from reporting.
  if (!campaignId) return <div className={styles.frame}><iframe title={title} src={'https://www.youtube.com/embed/' + videoId} referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /></div>;
  return <div ref={frame} className={styles.frame} />;
}

export function VideoAd({ source, fallback, campaignId, advertiser, cta, href, premium, locale, sponsored }: Props) {
  const bn = locale === 'bn';
  const label = sponsored ? (bn ? 'স্পনসরড' : 'Sponsored') : (bn ? 'বিজ্ঞাপন' : 'Advertisement');
  // Uploaded images come in fixed widths; the frame is about 360px wide in the sidebar and up to 800px in the strip.
  const frame = { campaignId, locale, title: label + ' · ' + advertiser, fallback: fallback?.replace(/\/w\d+$/, premium ? '/w1200' : '/w768') };
  return (
    <aside className={premium ? styles.premium : styles.standard} aria-label={label} data-campaign={campaignId}>
      <div>
        <div className={styles.label}>{label}</div>
        {source.kind === 'mp4'
          ? <NativeFrame key={source.url} url={source.url} {...frame} />
          : <YouTubeFrame key={source.id} videoId={source.id} {...frame} />}
      </div>
      <div className={styles.details}>
        <strong>{advertiser}</strong>
        <a href={href || undefined} target="_blank" rel="sponsored noopener noreferrer">{cta || (bn ? 'আরও জানুন' : 'Learn more')}</a>
      </div>
    </aside>
  );
}
