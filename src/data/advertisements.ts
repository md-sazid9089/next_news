import type { Advertisement } from '@/types/article';

/**
 * Local demonstration advertisement creatives. Sizes match the slots measured
 * on the reference homepage (728x90 leaderboard, 300x250 rail units, a full
 * width campaign strip and the Next Multimedia promo banner).
 */
export const ads = {
  leaderboard: { id: 'ad-top', src: '/advertisements/leaderboard-728x90.svg', alt: 'Demo advertisement: Riverline Ceramics', width: 728, height: 90, href: '/advertisement' },
  rail1: { id: 'ad-rail-1', src: '/advertisements/rail-300x250-bank.svg', alt: 'Demo advertisement: Meghna Savings Bank', width: 300, height: 250, href: '/advertisement' },
  rail2: { id: 'ad-rail-2', src: '/advertisements/rail-300x250-cable.svg', alt: 'Demo advertisement: Bijoy Cables', width: 300, height: 250, href: '/advertisement' },
  rail3: { id: 'ad-rail-3', src: '/advertisements/rail-300x250-university.svg', alt: 'Demo advertisement: Eastbank University admissions', width: 300, height: 250, href: '/advertisement' },
  spotlight1: { id: 'ad-spot-1', src: '/advertisements/rail-300x250-property.svg', alt: 'Demo advertisement: Lakeview Properties', width: 300, height: 250, href: '/advertisement' },
  spotlight2: { id: 'ad-spot-2', src: '/advertisements/rail-300x250-event.svg', alt: 'Demo advertisement: Women in Leadership Summit', width: 300, height: 250, href: '/conference-hall' },
  leaderboardMobile: { id: 'ad-top-mobile', src: '/advertisements/leaderboard-mobile-320x90.svg', alt: 'Demo advertisement: Riverline Ceramics', width: 320, height: 90, href: '/advertisement' },
  campaignMobile: { id: 'ad-campaign-mobile', src: '/advertisements/campaign-mobile-732x196.svg', alt: 'Demo campaign: 16 days against gender-based violence', width: 732, height: 196, href: '/opinion' },
  campaign: { id: 'ad-campaign', src: '/advertisements/campaign-1520x100.svg', alt: 'Demo campaign: 16 days against gender-based violence', width: 1520, height: 100, href: '/opinion' },
  multimedia: { id: 'ad-multimedia', src: '/advertisements/next-multimedia-1600x272.svg', alt: 'Next Multimedia — watch video reports', width: 1600, height: 272, href: '/next-multimedia' },
} satisfies Record<string, Advertisement>;
