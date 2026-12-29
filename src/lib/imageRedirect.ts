import { CLOUD_ID, VARIANT_WIDTHS, cloudinaryConfig, signedUrl, type Variant } from '@/lib/cloudinary';
import { previewKey, socialPreview } from '@/lib/socialPreview';
import type { MediaAsset } from '@/admin/types';

const VARIANTS = new Set<string>([...VARIANT_WIDTHS.map((w) => `w${w}`), 'og']);
const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

export type CloudAsset = MediaAsset & { cloud?: { publicId: string; version: number } };

/**
 * Answers `/img/<id>/<variant>` with a redirect to a signed, optimised Cloudinary URL. `allowed` decides access:
 * published-only for readers, any asset for signed-in staff. Readers' redirects may be cached briefly by the CDN;
 * staff redirects are never stored.
 *
 * The public social preview (`og`) is the exception: this server sends the picture itself (see `socialPreview`), because
 * crawlers fetch it thousands of times. `ifNoneMatch` lets a crawler that kept the picture skip the download.
 */
export async function imageRedirect(rawId: string, rawVariant: string, allowed: (asset: CloudAsset) => Promise<boolean>, audience: 'public' | 'staff', uncropped = false, ifNoneMatch: string | null = null) {
  if (!CLOUD_ID.test(rawId) || !VARIANTS.has(rawVariant)) return notFound();
  const cfg = cloudinaryConfig();
  if (!cfg) return notFound();
  const { readMedia } = await import('@/cms/mediaRecords');
  const asset = await readMedia(rawId);
  if (!asset?.cloud || !(await allowed(asset))) return notFound();
  const location = signedUrl(cfg, asset.cloud.publicId, asset.cloud.version, rawVariant as Variant, { width: asset.width, height: asset.height, crop: uncropped && audience === 'staff' ? undefined : asset.crop, focal: asset.focal, format: asset.format });
  if (rawVariant === 'og' && audience === 'public') {
    // No copy in between may answer for us: an unpublished or deleted photo is refused from the next request on.
    const headers = { ETag: `"${previewKey(location)}"`, 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Robots-Tag': 'noindex' };
    const picture = await socialPreview(rawId, location);
    if (picture) {
      return ifNoneMatch?.includes(headers.ETag)
        ? new Response(null, { status: 304, headers })
        : new Response(new Uint8Array(picture), { headers: { ...headers, 'Content-Type': 'image/jpeg', 'Content-Length': String(picture.length) } });
    }
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      // Browsers never keep the redirect, so a reader always asks again; the CDN keeps it for one minute. Deleting,
      // unpublishing or re-cropping therefore reaches every reader within about a minute, and the signed address of a
      // deleted image is a 404 at Cloudinary too (its CDN copy is invalidated on delete). Staff answers are never shared.
      'Cache-Control': audience === 'public' ? 'public, max-age=0, must-revalidate' : 'private, no-store',
      ...(audience === 'public' ? { 'Vercel-CDN-Cache-Control': 'max-age=60' } : {}),
      'X-Robots-Tag': 'noindex',
    },
  });
}
