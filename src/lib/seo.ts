import type { Metadata } from 'next';
import { brand } from '@/config/brand';
import type { Locale } from '@/i18n/config';

function localizedPath(path: string, locale: Locale): string {
  if (locale !== 'bn') return path;
  return path === '/' ? '/bn' : `/bn${path}`;
}

export function pageMetadata({ title, description = brand.description, path, locale = 'en' }: { title: string; description?: string; path: string; locale?: Locale }): Metadata {
  const ogTitle = `${title} | ${brand.name}`;
  const canonical = localizedPath(path, locale);
  return {
    title,
    description,
    alternates: {
      canonical,
      languages: {
        en: path,
        bn: localizedPath(path, 'bn'),
      },
    },
    openGraph: {
      type: 'website',
      siteName: brand.name,
      title: ogTitle,
      description,
      url: canonical,
      locale: locale === 'bn' ? 'bn_BD' : 'en_US',
      images: [{ url: brand.logo.ogImage, width: 1200, height: 630, alt: `${brand.name} — ${brand.tagline}` }],
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description,
      images: [brand.logo.ogImage],
    },
  };
}
