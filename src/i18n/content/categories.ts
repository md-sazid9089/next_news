import { categories, mainNavCategories } from '@/data/categories';
import type { Category, Subcategory } from '@/types/category';
import type { Locale } from '../config';

const categoryBn: Record<string, { name: string; description: string; subs: Record<string, string> }> = {
  news: { name: 'সংবাদ', description: 'সর্বশেষ খবর, জাতীয় বিষয় এবং বাংলাদেশ ও বিশ্ব জুড়ে প্রতিবেদন।', subs: { politics: 'রাজনীতি', governance: 'শাসন', 'crime-justice': 'অপরাধ ও বিচার', 'accidents-fires': 'দুর্ঘটনা ও অগ্নিকাণ্ড', technology: 'প্রযুক্তি', education: 'শিক্ষা', healthcare: 'স্বাস্থ্যসেবা', environment: 'পরিবেশ', world: 'বিশ্ব', bangladesh: 'বাংলাদেশ' } },
  opinion: { name: 'মতামত', description: 'সম্পাদকীয়, কলাম, সাক্ষাৎকার ও শ্রদ্ধাঞ্জলি।', subs: { editorial: 'সম্পাদকীয়', views: 'দৃষ্টিভঙ্গি', interviews: 'সাক্ষাৎকার', tribute: 'শ্রদ্ধাঞ্জলি' } },
  business: { name: 'বাণিজ্য', description: 'অর্থনীতি, বাজার, শিল্প ও উদ্যোগ।', subs: { economy: 'অর্থনীতি', agriculture: 'কৃষি', industry: 'শিল্প', startups: 'স্টার্টআপ', 'global-economy': 'বিশ্ব অর্থনীতি' } },
  sports: { name: 'খেলাধুলা', description: 'ক্রিকেট, ফুটবল, টেনিস ও আরও অনেক কিছু।', subs: { cricket: 'ক্রিকেট', football: 'ফুটবল', tennis: 'টেনিস', 'other-sports': 'অন্যান্য খেলা' } },
  lifestyle: { name: 'জীবনযাপন', description: 'ফ্যাশন, সম্পর্ক, সুস্থতা, খাদ্য ও ভ্রমণ।', subs: { fashion: 'ফ্যাশন', 'relationships-family': 'সম্পর্ক', 'health-wellness': 'স্বাস্থ্য', 'food-recipes': 'খাবার', 'travel-leisure': 'ভ্রমণ', 'life-living': 'জীবনযাপন' } },
  culture: { name: 'সংস্কৃতি', description: 'বিনোদন, বই, ঐতিহ্য, সিনেমা, সংগীত ও শিল্প।', subs: { entertainment: 'বিনোদন', 'books-literature': 'বই ও সাহিত্য', heritage: 'ঐতিহ্য', 'tv-film': 'টেলিভিশন ও সিনেমা', music: 'সংগীত', 'theatre-arts': 'নাটক ও শিল্প' } },
  'slow-reads': { name: 'অবসরে পড়ুন', description: 'দীর্ঘ প্রতিবেদন, বিশ্লেষণ ও চিন্তাশীল প্রবন্ধ।', subs: { 'in-focus': 'ফোকাসে', 'geopolitical-insights': 'ভূ-রাজনৈতিক অন্তর্দৃষ্টি', 'big-picture': 'বড় চিত্র', wisdom: 'জ্ঞান', 'unheard-voices': 'না-শোনা কণ্ঠ' } },
  youth: { name: 'তরুণ', description: 'অধ্যয়ন, ক্যারিয়ার, ক্যাম্পাস জীবন ও জনপ্রিয় সংস্কৃতি।', subs: { academics: 'অধ্যয়ন', 'career-skills': 'ক্যারিয়ার ও দক্ষতা', campus: 'ক্যাম্পাস জীবন', 'off-campus': 'অফ ক্যাম্পাস', 'pop-culture': 'জনপ্রিয় সংস্কৃতি' } },
  'tnn-plus': { name: 'TNN+', description: 'তদন্ত, গোলটেবিল, সাপ্লিমেন্ট ও বিশেষ প্রকল্প।', subs: { 'business-plus': 'বাণিজ্য +', 'investigative-stories': 'তদন্তমূলক সংবাদ', roundtables: 'গোলটেবিল', supplements: 'সাপ্লিমেন্ট', 'law-our-rights': 'আইন ও আমাদের অধিকার', 'my-dhaka': 'আমার ঢাকা' } },
  'next-multimedia': { name: 'Next Multimedia', description: 'ভিডিও প্রতিবেদন, ব্যাখ্যা ও তথ্যচিত্র।', subs: { videos: 'ভিডিও', explainers: 'ব্যাখ্যা', documentaries: 'তথ্যচিত্র' } },
};

function localizeSubcategory(sub: Subcategory, categorySlug: string): Subcategory {
  const name = categoryBn[categorySlug]?.subs[sub.slug];
  return name ? { ...sub, name } : sub;
}

export function localizeCategory(category: Category, locale: Locale): Category {
  if (locale !== 'bn') return category;
  const bn = categoryBn[category.slug];
  if (!bn) return category;
  return { ...category, name: bn.name, description: bn.description, subcategories: category.subcategories.map((s) => localizeSubcategory(s, category.slug)) };
}

export function localizedCategories(locale: Locale): Category[] {
  return categories.map((c) => localizeCategory(c, locale));
}

export function localizedMainNavCategories(locale: Locale): Category[] {
  return mainNavCategories.map((c) => localizeCategory(c, locale));
}
