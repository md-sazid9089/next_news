/** Raster image types accepted for uploads. SVG is deliberately absent: it can carry scripts. */
export const IMAGE_MIME = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'] as const;
export type ImageMime = (typeof IMAGE_MIME)[number];

export const isImageMime = (v: unknown): v is ImageMime => typeof v === 'string' && (IMAGE_MIME as readonly string[]).includes(v);

/** The type a file's leading bytes (magic number) actually declare, or null for anything else (SVG, executables, …). */
export function sniffImage(b: Uint8Array): ImageMime | null {
  const at = (i: number, ...v: number[]) => v.every((x, j) => b[i + j] === x);
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') return 'image/gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'image/webp';
  if (ascii(4, 4) === 'ftyp' && ['avif', 'avis'].includes(ascii(8, 4))) return 'image/avif';
  return null;
}
