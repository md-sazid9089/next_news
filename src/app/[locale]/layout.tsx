import { BreakingBanner } from '@/components/layout/BreakingBanner';
import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { brand } from '@/config/brand';
import { Footer } from '@/components/layout/Footer';
import { Tracker } from '@/components/analytics/Tracker';
import { Header } from '@/components/layout/Header';
import { TopAdvertisement } from '@/components/homepage/TopAdvertisement';
import { locales, isLocale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { getContent } from '@/lib/content';
import { getPublicContact } from '@/lib/siteSettings';
import { ibmPlexSerif, inter, libreCaslonCondensed, notoSansBengali, notoSerifBengali, unifraktur } from '../fonts';
import '@/styles/tokens.css';
import { indexingEnabled } from '@/lib/indexing';
import '@/styles/globals.css';
import '@/styles/typography.css';
import '@/styles/responsive.css';

export const metadata: Metadata = {
  metadataBase: new URL(brand.siteUrl),
  title: {
    default: `${brand.name} — ${brand.tagline}`,
    template: `%s | ${brand.name}`,
  },
  description: brand.description,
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
  robots: indexingEnabled
    ? { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } }
    : { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: brand.primaryColor,
};

export const revalidate = 300;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function RootLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  if (!isLocale(rawLocale)) notFound();
  const locale = rawLocale;
  const [content, contact] = await Promise.all([getContent(locale), getPublicContact()]);
  const sameAs = [contact.facebook, contact.x].filter(Boolean);
  const orgContact = { ...(sameAs.length ? { sameAs } : {}), ...(contact.email ? { email: contact.email } : {}) };
  const stories = content.home.mastheadStories;
  const logoUrl = `${brand.siteUrl}${brand.logo.icon512}`;
  const structuredData = [
    { '@context': 'https://schema.org', '@type': 'Organization', name: brand.name, url: brand.siteUrl, logo: logoUrl, ...orgContact },
    { '@context': 'https://schema.org', '@type': 'WebSite', name: brand.name, url: brand.siteUrl, publisher: { '@type': 'Organization', name: brand.name, logo: logoUrl } },
  ];
  const fontClass = `${ibmPlexSerif.variable} ${inter.variable} ${libreCaslonCondensed.variable} ${unifraktur.variable} ${locale === 'bn' ? `${notoSansBengali.variable} ${notoSerifBengali.variable}` : ''}`;
  return (
    <html lang={locale} className={fontClass} data-locale={locale}>
      <body className={locale === 'bn' ? 'bn' : undefined}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@graph': [
                { '@type': 'NewsMediaOrganization', '@id': `${brand.siteUrl}/#organization`, name: brand.name, url: brand.siteUrl, logo: { '@type': 'ImageObject', url: `${brand.siteUrl}${brand.logo.icon512}` }, ...orgContact },
                { '@type': 'WebSite', '@id': `${brand.siteUrl}/#website`, name: brand.name, url: brand.siteUrl, inLanguage: ['en', 'bn'], publisher: { '@id': `${brand.siteUrl}/#organization` } },
              ],
            }).replace(/</g, '\\u003c'),
          }}
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
        <a href="#main" className="skip-link">{t(locale, 'skipToContent')}</a>
        <TopAdvertisement />
        <Header stories={stories} locale={locale} />
        <BreakingBanner stories={content.breaking} locale={locale} />
        <main id="main">{children}</main>
        <Tracker />
        <Footer locale={locale} contact={contact} />
      </body>
    </html>
  );
}
