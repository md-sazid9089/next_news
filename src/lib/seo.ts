import type { Metadata } from 'next';
import { brand } from '@/config/brand';
import type { Locale } from '@/i18n/config';

function localizedPath(path: string, locale: Locale): string {
  if (locale !== 'bn') return path;
  return path === '/' ? '/bn' : `/bn${path}`;
}

const IMAGE_TYPE: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

/**
 * The social preview image. Cloudinary uploads use their explicit 1200x630 JPEG variant (the original photo, cropped
 * around its focal point); bundled photos are shared as-is with their real type, since their size is not known here.
 */
function shareImage(src: string | undefined, alt: string) {
  if (!src) return undefined;
  if (src.startsWith('/img/')) return { url: src.replace(/\/[a-z0-9]+$/, '/og'), width: 1200, height: 630, type: 'image/jpeg', alt };
  const type = IMAGE_TYPE[src.split('?')[0]!.split('.').pop()!.toLowerCase()];
  return { url: src, alt, ...(type ? { type } : {}) };
}

export interface ArticleMeta {
  image?: { src: string; alt: string };
  publishedTime?: string;
  modifiedTime?: string;
  section?: string;
  /** Languages this article is actually published in; hreflang only lists those. */
  languages?: Locale[];
}

export function pageMetadata({ title, description = brand.description, path, locale = 'en', article }: { title: string; description?: string; path: string; locale?: Locale; article?: ArticleMeta }): Metadata {
  const ogTitle = path === '/' ? brand.name : `${title} | ${brand.name}`;
  const canonical = localizedPath(path, locale);
  const image = shareImage(article?.image?.src, article?.image?.alt || title);
  const first = image ?? { url: brand.logo.ogImage, width: 1200, height: 630, type: 'image/png', alt: `${brand.name} — ${brand.tagline}` };
  const images = [first];
  const languages = article?.languages ?? (['en', 'bn'] as Locale[]);
  return {
    title,
    description,
    alternates: {
      canonical,
      languages: Object.fromEntries(languages.map((l) => [l, localizedPath(path, l)])),
    },
    openGraph: {
      ...(article
        ? { type: 'article' as const, publishedTime: article.publishedTime, modifiedTime: article.modifiedTime ?? article.publishedTime, section: article.section }
        : { type: 'website' as const }),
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
      images: [{ url: first.url, alt: first.alt }],
    },
  };
}
