import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { ibmPlexSerif, inter, unifraktur } from '@/app/fonts';
import { brand } from '@/config/brand';
import '@/admin/styles/admin.css';

// Public account-recovery pages: reachable from any device, never indexed, never cached, no referrer.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'Newsroom account', template: '%s · The Next News newsroom' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
  referrer: 'no-referrer',
  icons: { icon: brand.logo.favicon },
};

export const viewport: Viewport = { themeColor: '#10213a', width: 'device-width', initialScale: 1 };

export default function StaffAccountLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${ibmPlexSerif.variable} ${unifraktur.variable}`}>
      <body>{children}</body>
    </html>
  );
}
