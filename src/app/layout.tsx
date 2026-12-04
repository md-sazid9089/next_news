import type { Metadata, Viewport } from 'next';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { TopAdvertisement } from '@/components/homepage/TopAdvertisement';
import { homepage } from '@/data/homepage';
import { getArticles } from '@/lib/articles';
import { ibmPlexSerif, inter, libreCaslonCondensed, notoSansBengali, unifraktur } from './fonts';
import '@/styles/tokens.css';
import '@/styles/globals.css';
import '@/styles/typography.css';
import '@/styles/responsive.css';

export const metadata: Metadata = {
  title: {
    default: 'The Daily Star — Unofficial Educational Clone',
    template: '%s | Daily Star Educational Clone',
  },
  description:
    'An unofficial, educational frontend clone of a Bangladeshi English-language newspaper homepage. Not affiliated with The Daily Star.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#ffffff',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const stories = getArticles(homepage.mastheadStories);
  return (
    <html
      lang="en"
      className={`${ibmPlexSerif.variable} ${inter.variable} ${libreCaslonCondensed.variable} ${notoSansBengali.variable} ${unifraktur.variable}`}
    >
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        <TopAdvertisement />
        <Header stories={stories} />
        <main id="main">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
