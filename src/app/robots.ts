import type { MetadataRoute } from 'next';
import { brand } from '@/config/brand';
import { indexingEnabled } from '@/lib/indexing';

/** Blocks all crawling until indexing is switched on (see `@/lib/indexing`); pages carry a matching robots meta tag. */
export default function robots(): MetadataRoute.Robots {
  if (!indexingEnabled) return { rules: [{ userAgent: '*', disallow: '/' }] };
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/staff-account', '/search', '/bn/search'] }],
    sitemap: [`${brand.siteUrl}/sitemap.xml`, `${brand.siteUrl}/news-sitemap.xml`],
    host: brand.siteUrl,
  };
}
