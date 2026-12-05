import type { Metadata, Viewport } from 'next';
import { brand } from '@/config/brand';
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
  metadataBase: new URL(brand.siteUrl),
  title: {
    default: `${brand.name} — ${brand.tagline}`,
    template: `%s | ${brand.name}`,
  },
  description: `${brand.description} Demonstration content only.`,
  applicationName: brand.name,
  alternates: { canonical: '/' },
  icons: {
    icon: [
      { url: brand.logo.favicon, type: 'image/x-icon', sizes: 'any' },
      { url: brand.logo.icon192, type: 'image/png', sizes: '192x192' },
      { url: brand.logo.icon512, type: 'image/png', sizes: '512x512' },
    ],
    apple: [{ url: brand.logo.appleTouchIcon, type: 'image/png', sizes: '180x180' }],
  },
  openGraph: {
    type: 'website',
    siteName: brand.name,
    title: brand.name,
    description: brand.description,
    locale: 'en_US',
    images: [{ url: brand.logo.ogImage, width: 1200, height: 630, alt: `${brand.name} — ${brand.tagline}` }],
  },
  twitter: {
    card: 'summary_large_image',
    title: brand.name,
    description: brand.description,
    images: [brand.logo.ogImage],
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: brand.primaryColor,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const stories = getArticles(homepage.mastheadStories);
  const logoUrl = `${brand.siteUrl}${brand.logo.icon512}`;
  const structuredData = [
    { '@context': 'https://schema.org', '@type': 'Organization', name: brand.name, url: brand.siteUrl, logo: logoUrl },
    { '@context': 'https://schema.org', '@type': 'WebSite', name: brand.name, url: brand.siteUrl, publisher: { '@type': 'Organization', name: brand.name, logo: logoUrl } },
  ];
  return (
    <html
      lang="en"
      className={`${ibmPlexSerif.variable} ${inter.variable} ${libreCaslonCondensed.variable} ${notoSansBengali.variable} ${unifraktur.variable}`}
    >
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
        <a href="#main" className="skip-link">Skip to content</a>
        <TopAdvertisement />
        <Header stories={stories} />
        <main id="main">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
