import { createHash, randomUUID } from 'node:crypto';

/**
 * Cloudinary media, server side only. The API secret never leaves the server: the browser gets a short-lived signature
 * for one fixed set of upload parameters, uploads straight to Cloudinary (so Vercel's 4.5 MB body limit does not apply),
 * and the server then reads the stored asset back from the Admin API before anything is saved in Neon.
 *
 * Assets are stored with delivery type `authenticated`: Cloudinary serves them only through URLs signed with the API
 * secret. Readers reach them through `/img/<id>/<variant>`, which redirects to a signed, optimised URL only for staff or
 * for images used by a published article. A small, fixed set of variants keeps free-tier transformations low.
 */

export const CLOUD_ID = /^cl-[0-9a-f-]{36}$/;
export const ALLOWED_FORMATS = ['jpg', 'png', 'webp', 'gif', 'avif'] as const;
/** Free plan's per-image limit is 10 MB; the master copy is normalised to 2400 px on its longest side at upload. */
/** Upload size cap: `TNN_MAX_IMAGE_MB` (1–10, default 10; Cloudinary's free plan stops at 10 MB per image). */
export const MAX_IMAGE_BYTES = Math.round(Math.min(10, Math.max(1, Number(process.env.TNN_MAX_IMAGE_MB) || 10)) * 1024 * 1024);
export const maxImageMessage = (bytes = MAX_IMAGE_BYTES) => `Images must be ${Math.round(bytes / 1048576)} MB or smaller.`;
export const MAX_MASTER_PX = 2400;
export const VARIANT_WIDTHS = [320, 480, 640, 768, 1200, 1600] as const;
export type Variant = `w${(typeof VARIANT_WIDTHS)[number]}` | 'og';

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  /** Namespace per environment, so preview uploads can never touch production assets. */
  folder: string;
}

export function cloudinaryConfig(env: Record<string, string | undefined> = process.env): CloudinaryConfig | null {
  const cloudName = (env.CLOUDINARY_CLOUD_NAME ?? env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ?? '').trim();
  const apiKey = (env.CLOUDINARY_API_KEY ?? '').trim();
  const apiSecret = (env.CLOUDINARY_API_SECRET ?? '').trim();
  if (!/^[a-z0-9_-]{3,64}$/i.test(cloudName) || !/^\d{6,20}$/.test(apiKey) || apiSecret.length < 16) return null;
  const stage = (env.VERCEL_ENV ?? 'local').trim() === 'production' ? 'production' : (env.VERCEL_ENV ?? 'local').trim() === 'preview' ? 'preview' : 'local';
  const folder = (env.CLOUDINARY_FOLDER ?? `tnn/${stage}`).trim();
  if (!/^[a-z0-9/_-]{1,60}$/i.test(folder)) return null;
  return { cloudName, apiKey, apiSecret, folder };
}

/** Cloudinary's request signature: SHA-1 over the sorted parameters followed by the API secret. */
export function signParams(params: Record<string, string | number>, secret: string): string {
  const base = Object.keys(params)
    .filter((k) => params[k] !== '' && params[k] !== undefined)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return createHash('sha1').update(base + secret).digest('hex');
}

/** Delivery signature: first 8 characters of URL-safe base64 SHA-1 over "<transformation>/<public id>" + secret. */
export function signDelivery(toSign: string, secret: string): string {
  return createHash('sha1').update(toSign + secret).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').slice(0, 8);
}

/** Editorial choices for one image: crop box and focal point as fractions of the stored master, plus its size. */
export interface ImageEdit {
  width: number;
  height: number;
  crop?: { x: number; y: number; w: number; h: number };
  focal?: { x: number; y: number };
  /** Stored master format (e.g. `GIF`); GIFs keep their format so animation survives. */
  format?: string;
}

const px = (n: number) => Math.max(0, Math.round(n));

/**
 * The Cloudinary transformation for a variant. A crop (in master pixels) comes first, so every size shows the same
 * framing; the 1200×630 social image then fills around the focal point (or Cloudinary's automatic subject detection).
 */
export function variantTransformation(variant: Variant, edit?: ImageEdit): string {
  const steps: string[] = [];
  const crop = edit?.crop && edit.width > 0 && edit.height > 0 ? edit.crop : undefined;
  const box = crop
    ? { x: px(crop.x * edit!.width), y: px(crop.y * edit!.height), w: Math.max(1, px(crop.w * edit!.width)), h: Math.max(1, px(crop.h * edit!.height)) }
    : { x: 0, y: 0, w: edit?.width ?? 0, h: edit?.height ?? 0 };
  if (crop) steps.push(`c_crop,h_${box.h},w_${box.w},x_${box.x},y_${box.y}`);
  if (variant === 'og') {
    // Facebook previews get an explicit JPEG at 1200x630 instead of format negotiation.
    const focal = edit?.focal && box.w > 0 && box.h > 0 ? edit.focal : undefined;
    const fx = focal ? Math.min(box.w, Math.max(0, px(focal.x * edit!.width - box.x))) : 0;
    const fy = focal ? Math.min(box.h, Math.max(0, px(focal.y * edit!.height - box.y))) : 0;
    steps.push(focal ? `c_fill,g_xy_center,h_630,q_auto,w_1200,x_${fx},y_${fy},f_jpg` : 'c_fill,g_auto,w_1200,h_630,q_auto,f_jpg');
  } else {
    // Explicit format: f_auto picks JPEG XL for Safari 17+, which Cloudinary rejects (401) on authenticated delivery.
    const master = edit?.format?.toLowerCase();
    // GIF and WebP keep their format so animations survive; everything else (PNG, AVIF, JPEG) is served as JPEG.
    const format = master === 'gif' || master === 'webp' ? master : 'jpg';
    steps.push(`c_limit,w_${variant.slice(1)},q_auto,f_${format}`);
  }
  return steps.join('/');
}

export function signedUrl(cfg: CloudinaryConfig, publicId: string, version: number, variant: Variant, edit?: ImageEdit): string {
  const transformation = variantTransformation(variant, edit);
  const signature = signDelivery(`${transformation}/v${version}/${publicId}`, cfg.apiSecret);
  return `https://res.cloudinary.com/${cfg.cloudName}/image/authenticated/s--${signature}--/${transformation}/v${version}/${publicId}`;
}

export interface UploadTicket {
  uploadUrl: string;
  fields: Record<string, string>;
  assetId: string;
  maxBytes: number;
}

/**
 * Everything the browser may send is fixed and signed here: a server-chosen public id (no overwrite of anything else),
 * authenticated delivery, a format allow-list and the 2400 px normalisation. Any change to a field breaks the signature.
 */
export function uploadTicket(cfg: CloudinaryConfig, now = Date.now()): UploadTicket {
  const assetId = `cl-${randomUUID()}`;
  const params: Record<string, string | number> = {
    public_id: `${cfg.folder}/${assetId}`,
    timestamp: Math.floor(now / 1000),
    type: 'authenticated',
    overwrite: 'false',
    allowed_formats: ALLOWED_FORMATS.join(','),
    transformation: `c_limit,w_${MAX_MASTER_PX},h_${MAX_MASTER_PX}`,
  };
  const signature = signParams(params, cfg.apiSecret);
  const fields = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]));
  return { uploadUrl: `https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`, fields: { ...fields, api_key: cfg.apiKey, signature }, assetId, maxBytes: MAX_IMAGE_BYTES };
}

export interface VerifiedAsset {
  publicId: string;
  version: number;
  format: string;
  width: number;
  height: number;
  bytes: number;
}

const auth = (cfg: CloudinaryConfig) => `Basic ${Buffer.from(`${cfg.apiKey}:${cfg.apiSecret}`).toString('base64')}`;

/** Reads the stored asset from Cloudinary itself. Nothing the browser says about the file is trusted. */
export async function verifyUpload(cfg: CloudinaryConfig, assetId: string): Promise<VerifiedAsset | { error: string }> {
  if (!CLOUD_ID.test(assetId)) return { error: 'Unknown upload.' };
  const publicId = `${cfg.folder}/${assetId}`;
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/resources/image/authenticated/${publicId}`, {
    headers: { Authorization: auth(cfg) },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) return { error: 'The upload did not reach the media service. Try again.' };
  if (!response.ok) return { error: 'The media service could not confirm the upload.' };
  const r = (await response.json()) as { public_id: string; version: number; format: string; width: number; height: number; bytes: number; resource_type: string; type: string };
  if (r.public_id !== publicId || r.resource_type !== 'image' || r.type !== 'authenticated') return { error: 'The upload does not match.' };
  const problem =
    !(ALLOWED_FORMATS as readonly string[]).includes(r.format) ? 'Upload a JPEG, PNG, GIF, WebP or AVIF image.'
    : r.bytes > MAX_IMAGE_BYTES ? maxImageMessage()
    : r.width < 1 || r.height < 1 || r.width > MAX_MASTER_PX || r.height > MAX_MASTER_PX ? 'That image has unusual dimensions.'
    : null;
  if (problem) {
    await destroy(cfg, publicId).catch(() => undefined);
    return { error: problem };
  }
  return { publicId, version: r.version, format: r.format, width: r.width, height: r.height, bytes: r.bytes };
}

/** Deletes the master and its derived copies, and asks the CDN to drop cached copies. Safe to repeat. */
export async function destroy(cfg: CloudinaryConfig, publicId: string): Promise<'deleted' | 'not found'> {
  const params = { public_id: publicId, timestamp: Math.floor(Date.now() / 1000), type: 'authenticated', invalidate: 'true' };
  const body = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), api_key: cfg.apiKey, signature: signParams(params, cfg.apiSecret) });
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/destroy`, { method: 'POST', body, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Cloudinary destroy failed: ${response.status}`);
  const { result } = (await response.json()) as { result?: string };
  if (result === 'ok') return 'deleted';
  if (result === 'not found') return 'not found';
  throw new Error(`Cloudinary destroy: ${result}`);
}

/** Usage figures from Cloudinary's own Admin API, for the Media Library's free-tier summary. */
export async function usage(cfg: CloudinaryConfig): Promise<{ plan?: string; last_updated?: string; resources?: number; credits?: { usage: number; limit: number; used_percent: number }; storage?: { usage: number }; bandwidth?: { usage: number }; transformations?: { usage: number } } | null> {
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/usage`, { headers: { Authorization: auth(cfg) }, cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  return response.ok ? response.json() : null;
}

export const nearestWidth = (width: number): number => VARIANT_WIDTHS.find((w) => w >= width) ?? VARIANT_WIDTHS[VARIANT_WIDTHS.length - 1]!;
