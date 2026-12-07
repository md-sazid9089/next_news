'use client';

import { useEffect, useState } from 'react';
import { t } from '@/i18n/messages';
import { useLocale } from '@/i18n/useLocale';
import styles from './TopAdvertisement.module.css';

type BannerMedia = 'video' | 'gif' | 'poster';

function preferredMedia(): BannerMedia {
  if (typeof window === 'undefined') return 'video';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'poster';
  const probe = document.createElement('video');
  return probe.canPlayType('video/mp4') !== '' || probe.canPlayType('video/webm') !== '' ? 'video' : 'gif';
}

/**
 * Full-width animated brand banner above the masthead. MP4/WebM keep the native
 * 2500x250 (10:1) aspect ratio with a much smaller payload than the GIF; the GIF
 * is fetched only for browsers without video support, and reduced motion gets a
 * static WebP poster.
 */
export function TopAdvertisement() {
  const locale = useLocale();
  const [media, setMedia] = useState<BannerMedia>('video');

  useEffect(() => {
    const update = () => setMedia(preferredMedia());
    update();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    motion.addEventListener('change', update);
    return () => motion.removeEventListener('change', update);
  }, []);

  return (
    <aside className={styles.banner} aria-label={t(locale, 'headerBanner')}>
      {media === 'video' ? (
        <video
          autoPlay
          muted
          loop
          playsInline
          poster="/branding/header-banner-poster.webp"
          aria-label={t(locale, 'animatedHeaderBanner')}
          width={2500}
          height={250}
          onError={() => setMedia('gif')}
        >
          <source src="/branding/header-banner.mp4" type="video/mp4" />
          <source src="/branding/header-banner.webm" type="video/webm" />
        </video>
      ) : media === 'gif' ? (
        // eslint-disable-next-line @next/next/no-img-element -- GIF fallback for browsers without video support.
        <img src="/branding/header-banner.gif" alt={t(locale, 'animatedHeaderBanner')} width={2500} height={250} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- Static poster for prefers-reduced-motion.
        <img src="/branding/header-banner-poster.webp" alt="" aria-hidden="true" width={2500} height={250} />
      )}
    </aside>
  );
}
