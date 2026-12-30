/** The positions an advertiser can ask for, as they appear on the site (checked at 390 px and 1440 px wide). Shared by the public page, the enquiry form and the newsroom. */
import type { Locale } from '@/i18n/config';

type Text = Record<Locale, string>;

export type PlacementKey = 'campaign' | 'rail' | 'spot' | 'article' | 'multi' | 'pvideo' | 'svideo';

/** `id` is the placement a campaign is created in. */
export const PLACEMENT_NAMES: Record<PlacementKey, Text & { id: string }> = {
  campaign: { id: 'home-campaign', en: 'Campaign strip', bn: 'ক্যাম্পেইন ব্যানার' },
  rail: { id: 'home-rail', en: 'Homepage sidebar', bn: 'প্রচ্ছদের সাইডবার' },
  spot: { id: 'spotlight-side', en: 'Spotlight sidebar', bn: 'স্পটলাইটের সাইডবার' },
  article: { id: 'article-rail', en: 'Article sidebar', bn: 'সংবাদের পাশে' },
  multi: { id: 'multimedia-banner', en: 'Multimedia banner', bn: 'মাল্টিমিডিয়া ব্যানার' },
  pvideo: { id: 'after-spotlight-video', en: 'Premium video', bn: 'প্রিমিয়াম ভিডিও' },
  svideo: { id: 'spotlight-video', en: 'Standard video', bn: 'সাধারণ ভিডিও' },
};
export const PLACEMENT_KEYS = Object.keys(PLACEMENT_NAMES) as PlacementKey[];
export const isPlacement = (v: unknown): v is PlacementKey => typeof v === 'string' && Object.hasOwn(PLACEMENT_NAMES, v);

export interface PlacementGroup {
  name: Text;
  keys: PlacementKey[];
  where: Text;
  size: { mobile: string; desktop: string };
  file: Text;
  weight: { mobile: Text; desktop: Text };
  advice: Text;
}

const image: Text = { en: 'JPG, PNG, WebP or GIF', bn: 'JPG, PNG, WebP বা GIF' };
const kb = (n: number): Text => ({ en: `${n} KB or less`, bn: `সর্বোচ্চ ${n} KB` });
const mb: Text = { en: '2 MB or less', bn: 'সর্বোচ্চ 2 MB' };

export const PLACEMENT_GROUPS: PlacementGroup[] = [
  {
    name: PLACEMENT_NAMES.campaign, keys: ['campaign'],
    where: { en: 'Full width on the homepage, between the main stories and Spotlight.', bn: 'হোমপেজে প্রধান সংবাদ ও স্পটলাইটের মাঝখানে পুরো প্রস্থজুড়ে।' },
    size: { mobile: '732 × 196', desktop: '1520 × 100' }, file: image, weight: { mobile: kb(100), desktop: kb(150) },
    advice: { en: 'Send a separate file for each size. The desktop strip is too thin to read on a phone.', bn: 'দুই মাপের জন্য আলাদা ফাইল দিন। ডেস্কটপের ব্যানার মোবাইলে পড়া যায় না।' },
  },
  {
    name: PLACEMENT_NAMES.rail, keys: ['rail'],
    where: { en: 'Three positions beside the main stories. On phones they come after the main stories.', bn: 'প্রধান সংবাদের পাশে তিনটি জায়গা। মোবাইলে প্রধান সংবাদের পরে দেখা যায়।' },
    size: { mobile: '300 × 250', desktop: '300 × 250' }, file: image, weight: { mobile: kb(150), desktop: kb(150) },
    advice: { en: 'One file works on both devices.', bn: 'একই ফাইল দুই জায়গাতেই চলে।' },
  },
  {
    name: { en: 'Spotlight or article sidebar', bn: 'স্পটলাইট বা সংবাদের সাইডবার' }, keys: ['spot', 'article'],
    where: { en: 'Beside the Spotlight stories on the homepage, or beside the text of every news story.', bn: 'হোমপেজের স্পটলাইট সংবাদের পাশে, অথবা প্রতিটি সংবাদের লেখার পাশে।' },
    size: { mobile: '300 × 250', desktop: '300 × 250' }, file: image, weight: { mobile: kb(150), desktop: kb(150) },
    advice: { en: 'The article sidebar appears on desktop only.', bn: 'সংবাদের পাশের বিজ্ঞাপন শুধু ডেস্কটপে দেখা যায়।' },
  },
  {
    name: PLACEMENT_NAMES.multi, keys: ['multi'],
    where: { en: 'At the top of the Next Multimedia section of the homepage.', bn: 'হোমপেজের নেক্সট মাল্টিমিডিয়া অংশের শুরুতে।' },
    size: { mobile: '1600 × 272', desktop: '1600 × 272' }, file: image, weight: { mobile: kb(200), desktop: kb(200) },
    advice: { en: 'It is only about 58 px high on a phone, so use few words and large letters.', bn: 'মোবাইলে এর উচ্চতা প্রায় ৫৮ পিক্সেল, তাই কম কথা ও বড় অক্ষর ব্যবহার করুন।' },
  },
  {
    name: { en: 'Video', bn: 'ভিডিও বিজ্ঞাপন' }, keys: ['pvideo', 'svideo'],
    where: { en: 'Premium is a wide video after Spotlight. Standard sits beside the Spotlight stories.', bn: 'প্রিমিয়াম ভিডিও স্পটলাইটের পরে চওড়া জায়গায় চলে। সাধারণ ভিডিও স্পটলাইট সংবাদের পাশে থাকে।' },
    size: { mobile: '1280 × 720', desktop: '1280 × 720' }, file: { en: 'MP4 (H.264) and a still image', bn: 'MP4 (H.264) ও একটি স্থির ছবি' }, weight: { mobile: mb, desktop: mb },
    advice: { en: '10 to 20 seconds, repeats without sound.', bn: '১০ থেকে ২০ সেকেন্ড, শব্দ ছাড়া বারবার চলে।' },
  },
];

export const ENQUIRY_STAGES = ['new', 'contacted', 'quoted', 'won', 'closed'] as const;
export type EnquiryStage = (typeof ENQUIRY_STAGES)[number];

export interface AdEnquiry {
  id: string; created_at: string; name: string; email: string; phone: string; subject: string; message: string;
  placement: string; preferred_dates: string; lang: string; stage: EnquiryStage; note: string; campaign_id: string | null; delivery: string;
}

/** Latin digits, and nothing but digits and a leading plus; empty when it is not a phone number. */
export function cleanPhone(value: string): string {
  const latin = value.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[\s().-]/g, '');
  return /^\+?\d{9,15}$/.test(latin) ? latin : '';
}
