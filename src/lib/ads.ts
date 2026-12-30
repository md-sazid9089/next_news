import { selectVideo } from './videoAds';
/**
 * Public ad slots (server only). Each placement's slots show the newest live campaign whose creative was uploaded
 * through the newsroom (Cloudinary `/img/` path); otherwise the bundled house creative stays. A new placement (for
 * example a centred pop-up) only needs an entry here and a component that renders its slot.
 */
import { cache } from 'react';
import type { Campaign } from '@/admin/types';
import { hasDatabase } from '@/cms/client';
import { sharedRows } from '@/cms/store';
import { ads as house } from '@/data/advertisements';
import { expireAt } from '@/lib/pageTtl';
import type { Advertisement } from '@/types/article';

export type AdSlot = keyof typeof house | 'articleRail';
export type AdSlots = Record<AdSlot, Advertisement>;

/** Placement id → its slots in order; one campaign fills each group (a desktop/mobile pair counts as one). */
export const PLACEMENT_SLOTS: Record<string, AdSlot[][]> = {
  'home-rail': [['rail1'], ['rail2'], ['rail3']],
  'home-campaign': [['campaign', 'campaignMobile']],
  'spotlight-side': [['spotlight1'], ['spotlight2']],
  'article-rail': [['articleRail']],
  'multimedia-banner': [['multimedia']],
};

const UPLOADED = /^\/img\/cl-[0-9a-f-]{36}\/w\d+$/;

export function liveCampaigns(list: Campaign[], now: number): Campaign[] {
  return list
    .filter((c) => !c.paused && UPLOADED.test(c.creativeSrc) && Date.parse(c.startsAt) <= now && now < Date.parse(c.endsAt))
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
}

/** 300px units get the 640px variant (sharp on 2x screens); wide strips get 1600px. */
const sized = (src: string, width: number) => src.replace(/\/w\d+$/, width <= 320 ? '/w640' : '/w1600');

export function fillSlots(campaigns: Campaign[], now: number): AdSlots {
  const slots: AdSlots = { ...house, articleRail: house.rail1 };
  const live = liveCampaigns(campaigns, now);
  for (const [placement, groups] of Object.entries(PLACEMENT_SLOTS)) {
    live.filter((c) => c.placementId === placement).slice(0, groups.length).forEach((c, i) => {
      for (const key of groups[i]!) {
        const base = slots[key];
        const creative = key === 'campaignMobile' && c.creativeSrcMobile && UPLOADED.test(c.creativeSrcMobile) ? c.creativeSrcMobile : c.creativeSrc;
        slots[key] = { ...base, id: `campaign-${c.id}`, src: sized(creative, base.width), alt: c.advertiser, href: c.href, campaignId: c.id, sponsored: c.sponsored };
      }
    });
  }
  return slots;
}

/** The next moment a campaign starts or ends, when pages showing it must be rendered again. */
export function nextCampaignChange(list: Campaign[], now: number): number | undefined {
  const times = list.filter((c) => !c.paused).flatMap((c) => [Date.parse(c.startsAt), Date.parse(c.endsAt)]).filter((t) => t > now);
  return times.length ? Math.min(...times) : undefined;
}

export const getCampaigns = cache(async (): Promise<Campaign[]> => {
  if (!hasDatabase()) return [];
  try {
    const list = (await sharedRows('campaign')).map((r) => r.data as Campaign);
    await expireAt(nextCampaignChange(list, Date.now()));
    return list;
  } catch {
    return [];
  }
});

export const getAds = cache(async (): Promise<AdSlots> => fillSlots(await getCampaigns(), Date.now()));

export const getVideoAds = cache(async () => {
  const campaigns = await getCampaigns();
  const now = Date.now();
  return {
    standard: selectVideo(campaigns, 'spotlight-video', now),
    premium: selectVideo(campaigns, 'after-spotlight-video', now),
  };
});
