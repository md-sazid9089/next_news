import { withPayload } from '@payloadcms/next/withPayload';
import type { NextConfig } from 'next';

// Allow the Figma Make preview origin during development only.
const previewHost = process.env.FIGMA_PUBLIC_URL
  ? new URL(process.env.FIGMA_PUBLIC_URL).hostname
  : undefined;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Native Argon2id binding: loaded from node_modules at runtime instead of being bundled.
  serverExternalPackages: ['@node-rs/argon2'],
  env: {
    NEXT_PUBLIC_LIVE_EDITION: (process.env.DATABASE_URL || process.env.POSTGRES_URL) && process.env.PAYLOAD_SECRET ? '1' : '',
  },
  ...(process.env.FIGMA && previewHost ? { allowedDevOrigins: [previewHost] } : {}),
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  async redirects() {
    return [
      { source: '/ds-plus/:path*', destination: '/tnn-plus/:path*', permanent: true },
      { source: '/ds-multimedia/:path*', destination: '/next-multimedia/:path*', permanent: true },
    ];
  },
};

export default withPayload(nextConfig);
