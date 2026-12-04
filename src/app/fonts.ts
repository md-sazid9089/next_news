import { IBM_Plex_Serif, Inter, Noto_Sans_Bengali, Noto_Serif, UnifrakturMaguntia } from 'next/font/google';

/** Body copy: IBM Plex Serif (same family as the reference). */
export const ibmPlexSerif = IBM_Plex_Serif({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-ibm-plex-serif',
  display: 'swap',
});

/** UI, navigation and metadata: Inter (same family as the reference). */
export const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

/**
 * Headlines: the reference uses the proprietary "Denton Condensed". Noto Serif
 * with its width axis condensed is the closest openly licensed match in weight,
 * contrast and set width.
 */
export const notoSerif = Noto_Serif({
  subsets: ['latin'],
  axes: ['wdth'],
  variable: '--font-headline-serif',
  display: 'swap',
});

/** Bengali glyphs for the "বাংলা" edition link. */
export const notoSansBengali = Noto_Sans_Bengali({
  subsets: ['bengali'],
  weight: ['500'],
  variable: '--font-bengali',
  display: 'swap',
  preload: false,
});

/** Public blackletter face for the educational nameplate recreation. */
export const unifraktur = UnifrakturMaguntia({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-unifraktur',
  display: 'swap',
});
