import type { MetadataRoute } from 'next';
import { brand } from '@/config/brand';
import { robotsRules } from '@/config/deployment';
import { indexingEnabled } from '@/lib/indexing';

/** Who may crawl is decided by `robotsRules`; pages carry a matching robots meta tag. */
export default function robots(): MetadataRoute.Robots {
  const rules = robotsRules();
  if (!indexingEnabled) return { rules };
  return {
    rules,
    sitemap: [`${brand.siteUrl}/sitemap.xml`, `${brand.siteUrl}/news-sitemap.xml`],
    host: brand.siteUrl,
  };
}
