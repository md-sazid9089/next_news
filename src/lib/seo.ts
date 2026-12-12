import type { Metadata } from 'next';
import { brand } from '@/config/brand';
import type { Locale } from '@/i18n/config';

function localizedPath(path: string, locale: Locale): string {
  if (locale !== 'bn') return path;
  return path === '/' ? '/bn' : `/bn${path}`;
}

/** A Cloudinary image's explicit 1200x630 JPEG variant, which Facebook's crawler handles reliably. */
function shareImage(src?: string): string | undefined {
  if (!src) return undefined;
  return src.startsWith('/img/') ? src.replace(/\/[a-z0-9]+$/, '/og') : src;
}

export interface ArticleMeta {
  image?: { src: string; alt: string };
  publishedTime?: string;
  /** Languages this article is actually published in; hreflang only lists those. */
  languages?: Locale[];
}

export function pageMetadata({ title, description = brand.description, path, locale = 'en', article }: { title: string; description?: string; path: string; locale?: Locale; article?: ArticleMeta }): Metadata {
  const ogTitle = `${title} | ${brand.name}`;
  const canonical = localizedPath(path, locale);
  const image = shareImage(article?.image?.src);
  const images = image ? [{ url: image, width: 1200, height: 630, alt: article?.image?.alt || title }] : [{ url: brand.logo.ogImage, width: 1200, height: 630, alt: `${brand.name} — ${brand.tagline}` }];
  const languages = article?.languages ?? (['en', 'bn'] as Locale[]);
  return {
    title,
    description,
    alternates: {
      canonical,
      languages: Object.fromEntries(languages.map((l) => [l, localizedPath(path, l)])),
    },
    openGraph: {
      ...(article ? { type: 'article' as const, publishedTime: article.publishedTime } : { type: 'website' as const }),
      siteName: brand.name,
      title: ogTitle,
      description,
      url: canonical,
      locale: locale === 'bn' ? 'bn_BD' : 'en_US',
      images,
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description,
      images: [images[0]!.url],
    },
  };
}
