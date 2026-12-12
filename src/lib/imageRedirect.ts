import { CLOUD_ID, VARIANT_WIDTHS, cloudinaryConfig, signedUrl, type Variant } from '@/lib/cloudinary';
import type { MediaAsset } from '@/admin/types';

const VARIANTS = new Set<string>([...VARIANT_WIDTHS.map((w) => `w${w}`), 'og']);
const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

export type CloudAsset = MediaAsset & { cloud?: { publicId: string; version: number } };

/**
 * Answers `/img/<id>/<variant>` with a redirect to a signed, optimised Cloudinary URL. `allowed` decides access:
 * published-only for readers, any asset for signed-in staff. Readers' redirects may be cached briefly by the CDN;
 * staff redirects are never stored.
 */
export async function imageRedirect(rawId: string, rawVariant: string, allowed: (asset: CloudAsset) => Promise<boolean>, audience: 'public' | 'staff') {
  if (!CLOUD_ID.test(rawId) || !VARIANTS.has(rawVariant)) return notFound();
  const cfg = cloudinaryConfig();
  if (!cfg) return notFound();
  const { readMedia } = await import('@/cms/mediaRecords');
  const asset = await readMedia(rawId);
  if (!asset?.cloud || !(await allowed(asset))) return notFound();
  const location = signedUrl(cfg, asset.cloud.publicId, asset.cloud.version, rawVariant as Variant);
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      // Short CDN lifetime so unpublishing or deleting takes effect within minutes; staff answers are never shared.
      'Cache-Control': audience === 'public' ? 'public, max-age=60, s-maxage=300, stale-while-revalidate=60' : 'private, no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}
