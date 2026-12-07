import type { ArticleImage } from '@/types/article';
import type { Locale } from '../config';

const photoAltBn: Record<string, string> = {
  port: 'ভোরে নদী বন্দরে শিপিং কন্টেইনার ও গ্যানট্রি ক্রেন',
  street: 'বর্ষার আকাশে ব্যস্ত ঢাকার রাস্তায় রিকশা ও বাস',
  garment: 'গার্মেন্ট কারখানার মেঝেতে সেলাই মেশিনে শ্রমিকরা',
  cricket: 'ফ্লাডলাইট স্টেডিয়ামে কাভার ড্রাইভ খেলছেন একজন ব্যাটার',
  paddy: 'দূরে রেলসেতু নিয়ে সবুজ ধানক্ষেতে কৃষক',
  conference: 'মাইক্রোফোনসহ কনফারেন্স টেবিলে কর্মকর্তারা বসে আছেন',
  river: 'চওড়া নদীতে কাঠের যাত্রীবাহী নৌকা ও পণ্যবাহী বার্জ',
  football: 'সন্ধ্যার ম্যাচে ফুটবলাররা বলের জন্য লড়ছে',
  theatre: 'মঞ্চের আলোয় পোশাকে লোকনাট্য শিল্পীরা',
  campus: 'লাল ইটের বিশ্ববিদ্যালয় ক্যাম্পাস জুড়ে শিক্ষার্থীরা হাঁটছেন',
  phone: 'স্মার্টফোনে সতর্কতা দেখিয়ে হাত',
  fog: 'কুয়াশাচ্ছন্ন মহাসড়কে ট্রাকের পাশে হাঁটছে নারী',
};

function photoKey(src: string): string | undefined {
  const match = src.match(/\/images\/photos\/([a-z-]+?)(?:-bw)?\.jpg$/);
  return match?.[1];
}

export function localizeImage(image: ArticleImage, locale: Locale): ArticleImage {
  if (locale !== 'bn') return image;
  const key = photoKey(image.src);
  const alt = key ? photoAltBn[key] : undefined;
  if (!alt) return image;
  return {
    ...image,
    alt,
    caption: image.caption ? `${alt}। চিত্র: এই শিক্ষামূলক ডেমোর জন্য এআই দিয়ে তৈরি।` : undefined,
  };
}
