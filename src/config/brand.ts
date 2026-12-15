const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
const fallbackSiteUrl = 'https://zippy-carbon-v09j4mq.tmp.now';

function normalizeSiteUrl(url: string): string {
  const withProtocol = /^https?:\/\//.test(url) ? url : `https://${url}`;
  return withProtocol.replace(/\/+$/, '');
}

export const brand = {
  name: 'The Next News',
  shortName: 'TNN',
  projectName: 'the-next-news',
  primaryColor: '#172F4E',
  secondaryColor: '#FFFFFF',
  multimediaName: 'Next Multimedia',
  premiumSectionName: 'TNN+',
  tagline: 'Beyond the Headlines',
  description: 'The Next News is a digital news platform delivering timely news, insightful analysis and stories that matter, in both English and Bangla.',
  siteUrl: normalizeSiteUrl(configuredSiteUrl || fallbackSiteUrl),
  logo: {
    primary: '/branding/logo-primary.png',
    white: '/branding/logo-white.png',
    dark: '/branding/logo-dark.svg',
    wordmark: '/branding/wordmark.svg',
    /** Custom blackletter wordmark (1200x236, transparent). Dark ink for light backgrounds, light ink for dark ones. */
    wordmarkDark: '/branding/tnn-logo-dark.png',
    wordmarkLight: '/branding/tnn-logo-light.png',
    /** 2400x470 white wordmark for the oversized footer on wide / high-DPI screens. */
    wordmarkLightLarge: '/branding/tnn-logo-light-2400.png',
    icon192: '/branding/icon-192.png',
    icon512: '/branding/icon-512.png',
    appleTouchIcon: '/branding/apple-touch-icon.png',
    favicon: '/branding/favicon.ico',
    ogImage: '/branding/og-image.png',
  },
  social: {
    facebook: 'https://www.facebook.com/',
    youtube: 'https://www.youtube.com/',
    x: 'https://x.com/',
    pinterest: 'https://www.pinterest.com/',
    linkedin: 'https://www.linkedin.com/',
    instagram: 'https://www.instagram.com/',
  },
} as const;
