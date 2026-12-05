import type { MetadataRoute } from 'next';
import { brand } from '@/config/brand';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: brand.name,
    short_name: brand.shortName,
    description: brand.description,
    start_url: '/',
    display: 'standalone',
    background_color: brand.secondaryColor,
    theme_color: brand.primaryColor,
    icons: [
      { src: brand.logo.icon192, sizes: '192x192', type: 'image/png' },
      { src: brand.logo.icon512, sizes: '512x512', type: 'image/png' },
      { src: brand.logo.appleTouchIcon, sizes: '180x180', type: 'image/png' },
    ],
  };
}
