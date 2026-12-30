/** Pictures for the PDF (server only): each is fetched once per published revision, from the size already used on the site. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { AdminServiceError } from '@/admin/data/contract';
import { getCms } from '@/cms/client';
import { readMedia } from '@/cms/mediaRecords';
import { cloudinaryConfig, nearestWidth, signedUrl, type Variant } from '@/lib/cloudinary';
import type { EditionData, Rect } from './types';

/** Pixels per page unit: about 190 dpi on the printed page. */
const DENSITY = 2;

async function original(src: string, width: number): Promise<Uint8Array> {
  const cloud = /^\/img\/(cl-[0-9a-f-]{36})\//.exec(src)?.[1];
  if (cloud) {
    const [cfg, asset] = [cloudinaryConfig(), await readMedia(cloud)];
    if (!cfg || !asset?.cloud) throw new Error('image not available');
    const variant = `w${nearestWidth(width)}` as Variant;
    const url = signedUrl(cfg, asset.cloud.publicId, asset.cloud.version, variant, { width: asset.width, height: asset.height, crop: asset.crop, focal: asset.focal, format: asset.format });
    const response = await fetch(url, { signal: AbortSignal.timeout(15_000), cache: 'no-store' });
    if (!response.ok) throw new Error(`image answered ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  }
  const upload = /^\/media\/(up-[a-f0-9-]{36})\./.exec(src)?.[1];
  if (upload) {
    const found = await (await getCms()).find({ collection: 'media-files', where: { key: { equals: upload } }, depth: 0, limit: 1 });
    const file = found.docs[0] as unknown as { content: string } | undefined;
    if (!file) throw new Error('image not available');
    return new Uint8Array(Buffer.from(file.content, 'base64'));
  }
  const root = path.join(process.cwd(), 'public');
  const file = path.join(root, decodeURIComponent(src.split('?')[0]!));
  if (!file.startsWith(root + path.sep)) throw new Error('image not available');
  return new Uint8Array(await readFile(file));
}

/** Crops like `object-fit: cover` with the picture's focal point, so the PDF frames it as the website does. */
export async function cropTo(bytes: Uint8Array, box: Pick<Rect, 'w' | 'h'>, position = '50% 50%'): Promise<Uint8Array> {
  const image = sharp(bytes, { animated: false }).rotate();
  const { data, info } = await image.toBuffer({ resolveWithObject: true });
  const w = Math.max(1, Math.round(box.w * DENSITY));
  const h = Math.max(1, Math.round(box.h * DENSITY));
  const scale = Math.max(w / info.width, h / info.height);
  const cw = Math.min(info.width, Math.max(1, Math.round(w / scale)));
  const ch = Math.min(info.height, Math.max(1, Math.round(h / scale)));
  const share = (word: string | undefined) => (word === 'left' || word === 'top' ? 0 : word === 'right' || word === 'bottom' ? 1 : word?.endsWith('%') ? Math.min(1, Math.max(0, parseFloat(word) / 100)) : 0.5);
  const [px, py] = position.split(/\s+/);
  const out = await sharp(data)
    .extract({ left: Math.round((info.width - cw) * share(px)), top: Math.round((info.height - ch) * share(py)), width: cw, height: ch })
    .resize(Math.min(w, cw), Math.min(h, ch), { fit: 'fill' })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 74, mozjpeg: true })
    .toBuffer();
  return new Uint8Array(out);
}

export async function loadPictures(data: EditionData): Promise<Map<string, Uint8Array>> {
  const jobs = data.pages.flatMap((p) => p.stories.flatMap((s) => (s.image && data.stories[s.id]?.image ? [{ id: s.id, box: s.image }] : [])));
  const out = new Map<string, Uint8Array>();
  const next = async (): Promise<void> => {
    const job = jobs.shift();
    if (!job) return;
    const story = data.stories[job.id]!;
    try {
      out.set(job.id, await cropTo(await original(story.image!.src, job.box.w * DENSITY), job.box, story.image!.position));
    } catch (error) {
      console.error('E-paper picture failed', job.id, error);
      throw new AdminServiceError(`The picture of “${story.headline}” could not be loaded. Try again, or replace the story.`, 'validation');
    }
    return next();
  };
  await Promise.all(Array.from({ length: 4 }, next));
  return out;
}
