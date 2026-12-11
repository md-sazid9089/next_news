import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { ibmPlexSerif, inter, notoSansBengali, notoSerifBengali, unifraktur } from '@/app/fonts';
import { requireAdminBasePath } from '@/admin/server/config';
import { brand } from '@/config/brand';
import '@/admin/styles/admin.css';

// The admin path and session are request-time values; never prerender console pages.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'Newsroom Console', template: '%s · Newsroom Console' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
  referrer: 'no-referrer',
  icons: { icon: brand.logo.favicon },
};

export const viewport: Viewport = { themeColor: '#10213a', width: 'device-width', initialScale: 1 };

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  requireAdminBasePath();
  return (
    <html lang="en" className={`${inter.variable} ${ibmPlexSerif.variable} ${notoSansBengali.variable} ${notoSerifBengali.variable} ${unifraktur.variable}`}>
      <body>{children}</body>
    </html>
  );
}
