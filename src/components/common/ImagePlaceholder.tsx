import { ImageOff } from 'lucide-react';
import styles from './ImagePlaceholder.module.css';

/** Neutral placeholder for slots whose media is unavailable. */
export function ImagePlaceholder({ aspect = '16 / 9', label = 'Image unavailable' }: { aspect?: string; label?: string }) {
  return (
    <div className={styles.placeholder} style={{ aspectRatio: aspect }} role="img" aria-label={label}>
      <ImageOff size={24} strokeWidth={1.5} aria-hidden="true" />
    </div>
  );
}
