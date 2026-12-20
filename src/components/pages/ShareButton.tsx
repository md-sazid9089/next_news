'use client';

import { Share2 } from 'lucide-react';
import { useState } from 'react';
import styles from './pages.module.css';

/**
 * Shares the article's canonical path on the current host (no tracking parameters or hash) with the Web Share API,
 * otherwise copies it to the clipboard.
 */
export function ShareButton({ title, path, label = 'Share', copiedLabel = 'Link copied' }: { title: string; path: string; label?: string; copiedLabel?: string }) {
  const [copied, setCopied] = useState(false);
  const onClick = async () => {
    const url = `${window.location.origin}${path}`;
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
