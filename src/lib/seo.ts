import type { Metadata } from 'next';
import { brand } from '@/config/brand';

export function pageMetadata({ title, description = brand.description, path }: { title: string; description?: string; path: string }): Metadata {
  const ogTitle = `${title} | ${brand.name}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      siteName: brand.name,
      title: ogTitle,
      description,
      url: path,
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
