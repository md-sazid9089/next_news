import { AdminServiceError } from '@/admin/data/contract';
import type { CloudAsset } from '@/lib/imageRedirect';
import { verifyUpload, type CloudinaryConfig } from '@/lib/cloudinary';
import { withWriteLock } from './client';
import { readMedia } from './mediaRecords';
import { writeRow } from './store';

/**
 * Records a Cloudinary upload in Neon only after reading it back from Cloudinary: format, size and dimensions come from
 * the provider, never from the browser. Neon keeps the reference and metadata, not the image bytes. Idempotent: confirming
 * the same asset twice returns the stored record.
 */
export async function confirmCloudUpload(cfg: CloudinaryConfig, assetId: string, rawTitle: string, uploadedBy: string | null): Promise<CloudAsset> {
  const existing = await readMedia(assetId).catch(() => null);
  if (existing) return existing;
  const verified = await verifyUpload(cfg, assetId);
  if ('error' in verified) throw new AdminServiceError(verified.error, 'validation');
  const now = new Date().toISOString();
  const title = rawTitle.replace(/[^\p{L}\p{N} .()_-]/gu, '_').slice(0, 120) || 'image';
  const asset: CloudAsset & { uploadedBy?: string | null; provider: 'cloudinary' } = {
    id: assetId,
    kind: 'image',
    title,
    src: `/img/${assetId}/w1200`,
    thumb: `/img/${assetId}/w480`,
    alt: '',
    caption: '',
    credit: '',
    width: verified.width,
    height: verified.height,
    sizeKb: Math.max(1, Math.round(verified.bytes / 1024)),
    format: verified.format.toUpperCase(),
    uploadedAt: now,
    usedIn: [],
    provider: 'cloudinary',
    uploadedBy,
    cloud: { publicId: verified.publicId, version: verified.version },
  };
  await withWriteLock(async () => {
    await writeRow(`media:${assetId}`, 'media', asset, -Date.now());
    await writeRow(`activity:act-${Date.now()}`, 'activity', { id: `act-${Date.now()}`, at: now, action: 'media', target: title, detail: 'Uploaded to Cloudinary' }, -Date.now());
  });
  return asset;
}
