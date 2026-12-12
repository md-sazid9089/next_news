'use client';

import Image, { type ImageProps } from 'next/image';
import { isUpload } from '@/lib/uploads';

const WIDTHS = [320, 480, 640, 768, 1200, 1600];
const nearest = (w: number) => WIDTHS.find((x) => x >= w) ?? WIDTHS[WIDTHS.length - 1]!;

/**
 * next/image with the right delivery for each source. Cloudinary images (`/img/<id>/<variant>`) get a srcset from the
 * fixed Cloudinary variants (f_auto, q_auto), so Vercel's optimiser never re-encodes them; database uploads skip the
 * optimiser (see `isUpload`); bundled images keep Next's default optimiser.
 */
export function SmartImage({ alt, ...props }: ImageProps) {
  const src = typeof props.src === 'string' ? props.src : '';
  if (src.startsWith('/img/')) {
    const base = src.replace(/\/[a-z0-9]+$/, '');
    return <Image alt={alt} {...props} loader={({ width }) => `${base}/w${nearest(width)}`} />;
  }
  return <Image alt={alt} {...props} unoptimized={props.unoptimized ?? isUpload(src)} />;
}
