import type { MetadataRoute } from 'next';

/**
 * The site is not open to search engines yet: every page also carries `noindex, nofollow`.
 * Change both together when indexing is switched on.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', disallow: '/' }] };
}
