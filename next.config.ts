import type { NextConfig } from 'next';

// Allow the Figma Make preview origin during development only.
const previewHost = process.env.FIGMA_PUBLIC_URL
  ? new URL(process.env.FIGMA_PUBLIC_URL).hostname
  : undefined;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(process.env.FIGMA && previewHost ? { allowedDevOrigins: [previewHost] } : {}),
  images: {
    formats: ['image/avif', 'image/webp'],
  },
};

export default nextConfig;
