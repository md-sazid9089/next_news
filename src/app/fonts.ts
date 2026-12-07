import { IBM_Plex_Serif, Inter, Libre_Caslon_Condensed, Noto_Sans_Bengali, Noto_Serif_Bengali, UnifrakturMaguntia } from 'next/font/google';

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
 * Headlines: the reference uses the proprietary "Denton Condensed". Libre Caslon Condensed (OFL) was
 * selected from 34 candidates by a controlled metric comparison (glyph-shape IoU, width fit, vertical
 * profile, ink density). See research/TYPOGRAPHY_COMPARISON.md for the method and fitted parameters.
 */
export const libreCaslonCondensed = Libre_Caslon_Condensed({
  subsets: ['latin'],
  variable: '--font-headline-serif',
  display: 'swap',
  adjustFontFallback: false,
});

/** Bengali glyphs for the "বাংলা" edition link. */
export const notoSansBengali = Noto_Sans_Bengali({
  subsets: ['bengali'],
  weight: ['500'],
  variable: '--font-bengali',
  display: 'swap',
  preload: false,
});

/** Bengali serif face for Bangla headlines and article body copy. */
export const notoSerifBengali = Noto_Serif_Bengali({
  subsets: ['bengali'],
  weight: ['400', '600', '700'],
  variable: '--font-bengali-serif',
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
