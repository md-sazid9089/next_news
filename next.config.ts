import { withPayload } from '@payloadcms/next/withPayload';
import type { NextConfig } from 'next';

// Allow the Figma Make preview origin during development only.
const previewHost = process.env.FIGMA_PUBLIC_URL
  ? new URL(process.env.FIGMA_PUBLIC_URL).hostname
  : undefined;

/** The configured public address, when it is a www host: its bare domain redirects there permanently. */
const site = (() => {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? '');
    return url.hostname.startsWith('www.') ? url : null;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // A build starts one process per core: 47 on Hostinger, whose plan allows 120 for all its sites together.
  ...(process.env.TNN_DEPLOY_ENV ? { experimental: { cpus: 4 } } : {}),
  // Native Argon2id binding, and the e-paper's PDF writer and text shaper (WebAssembly): loaded from node_modules at runtime.
  serverExternalPackages: ['@node-rs/argon2', 'pdfkit', 'harfbuzzjs'],
  env: {
    NEXT_PUBLIC_LIVE_EDITION: (process.env.DATABASE_URL || process.env.POSTGRES_URL) && process.env.PAYLOAD_SECRET ? '1' : '',
  },
  ...(process.env.FIGMA && previewHost ? { allowedDevOrigins: [previewHost] } : {}),
  images: {
    // WebP only: encoding AVIF takes several times the CPU, which a shared Node host has little of. The optimiser only
    // handles images bundled with a deployment, so a result stays valid for a month.
    formats: ['image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  async rewrites() {
    return {
      beforeFiles: [],
      // The proxy skips addresses with a dot (files). Those that match no file, such as /wp-login.php, share one
      // not-found page instead of each being rendered and stored.
      afterFiles: [{ source: '/:path((?!_next/|api/|img/|media/).*\\..*)', destination: '/en/__not-found' }],
      fallback: [],
    };
  },
  async redirects() {
    return [
      ...(site ? [{ source: '/:path*', has: [{ type: 'host' as const, value: site.hostname.slice(4).replaceAll('.', '\\.') }], destination: `${site.origin}/:path*`, permanent: true }] : []),
      { source: '/ds-plus/:path*', destination: '/tnn-plus/:path*', permanent: true },
      { source: '/ds-multimedia/:path*', destination: '/next-multimedia/:path*', permanent: true },
    ];
  },
};

export default withPayload(nextConfig);
