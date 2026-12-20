'use client';

import { Share2 } from 'lucide-react';
import { useState } from 'react';
import styles from './pages.module.css';

/** Shares the canonical URL (no tracking parameters) with the Web Share API, otherwise copies it to the clipboard. */
export function ShareButton({ title, url, label = 'Share', copiedLabel = 'Link copied' }: { title: string; url: string; label?: string; copiedLabel?: string }) {
  const [copied, setCopied] = useState(false);
  const onClick = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* user dismissed the share sheet */
    }
  };
  return (
    <button type="button" className={styles.share} onClick={onClick}>
      {copied ? copiedLabel : label} <Share2 size={13} aria-hidden="true" />
    </button>
  );
}
