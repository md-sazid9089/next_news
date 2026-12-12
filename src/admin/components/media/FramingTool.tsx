'use client';

import { Crop, Crosshair, RotateCcw } from 'lucide-react';
import { useRef, useState, type PointerEvent } from 'react';
import { staffImageSrc } from '../../data/service';
import type { CropBox, FocalPoint } from '../../types';
import { Button } from '../ui';
import styles from './framing.module.css';

interface Props {
  src: string;
  alt: string;
  focal?: FocalPoint;
  crop?: CropBox;
  /** Cropping changes what Cloudinary serves, so it is offered for Cloudinary images only. */
  canCrop: boolean;
  onChange: (next: { focal?: FocalPoint; crop?: CropBox }) => void;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const round = (n: number) => Math.round(n * 1000) / 1000;
const pct = (n: number) => `${n * 100}%`;

/**
 * Tap the photo to mark the subject (focal point): cards and the Facebook preview crop around it. With Crop on, drag
 * across the photo to keep only that area at every size. Coordinates are fractions of the whole stored image.
 */
export function FramingTool({ src, alt, focal, crop, canCrop, onChange }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'focal' | 'crop'>('focal');
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<CropBox | null>(null);

  // The whole image (not the current crop), through the staff route for Cloudinary assets.
  const full = src.startsWith('/img/') ? `${staffImageSrc(src.replace(/\/[^/]+$/, '/w1200'))}?uncropped` : staffImageSrc(src);

  const at = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    const p = at(e);
    if (mode === 'focal') {
      onChange({ focal: { x: round(p.x), y: round(p.y) }, crop });
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag(p);
    setDraft({ x: p.x, y: p.y, w: 0, h: 0 });
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const p = at(e);
    setDraft({ x: Math.min(p.x, drag.x), y: Math.min(p.y, drag.y), w: Math.abs(p.x - drag.x), h: Math.abs(p.y - drag.y) });
  };
  const up = () => {
    if (!drag) return;
    setDrag(null);
    if (draft && draft.w >= 0.05 && draft.h >= 0.05) {
      const next = { x: round(draft.x), y: round(draft.y), w: round(draft.w), h: round(draft.h) };
      // Keep the focal point inside the kept area.
      const f = focal && focal.x >= next.x && focal.x <= next.x + next.w && focal.y >= next.y && focal.y <= next.y + next.h ? focal : { x: round(next.x + next.w / 2), y: round(next.y + next.h / 2) };
      onChange({ focal: f, crop: next });
    }
    setDraft(null);
  };

  const shown = draft ?? crop;
  return (
    <div className={styles.tool}>
      <div className={styles.modes} role="group" aria-label="Framing">
        <Button size="sm" variant={mode === 'focal' ? 'primary' : 'ghost'} icon={<Crosshair size={14} aria-hidden />} onClick={() => setMode('focal')} aria-pressed={mode === 'focal'}>Focal point</Button>
        {canCrop && <Button size="sm" variant={mode === 'crop' ? 'primary' : 'ghost'} icon={<Crop size={14} aria-hidden />} onClick={() => setMode('crop')} aria-pressed={mode === 'crop'}>Crop</Button>}
        {(focal || crop) && <Button size="sm" variant="ghost" icon={<RotateCcw size={14} aria-hidden />} onClick={() => onChange({})}>Reset framing</Button>}
      </div>
      <div
        ref={box}
        className={`${styles.stage} ${mode === 'crop' ? styles.cropping : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => { setDrag(null); setDraft(null); }}
        data-testid="framing-stage"
      >
        <img src={full} alt={alt} draggable={false} />
        {shown && shown.w > 0 && (
          <div className={styles.crop} style={{ left: pct(shown.x), top: pct(shown.y), width: pct(shown.w), height: pct(shown.h) }} data-testid="framing-crop" />
        )}
        {focal && <span className={styles.focal} style={{ left: pct(focal.x), top: pct(focal.y) }} data-testid="framing-focal" aria-hidden />}
      </div>
      <p className={styles.hint}>
        {mode === 'focal' ? 'Tap the most important part of the photo. Cards and the Facebook preview keep it in view.' : 'Drag across the photo to keep only that area. It applies to every size readers get.'}
        {focal && ` Focal point: ${Math.round(focal.x * 100)}% across, ${Math.round(focal.y * 100)}% down.`}
      </p>
    </div>
  );
}
