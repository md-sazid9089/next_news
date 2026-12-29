import type { Article, Author, Gallery } from '@/types/article';
import { getAuthor } from '@/data/authors';
import { localizedCategories } from './categories';
import { bnBody } from './body';
import { localizeImage } from './photos';
import { localizeRegion } from './regions';
import { articleBn } from '../articleBn';
import { localizeDigits } from '../format';
import type { Locale } from '../config';

export { localizedCategories, localizedMainNavCategories, localizeCategory } from './categories';
export { localizeStaticPage } from './static';
export { localizeImage } from './photos';
export { divisionLabel, districtLabel, localizeRegion } from './regions';

export const prefixBn: Record<string, string> = {
  Interview: 'সাক্ষাৎকার',
  Analysis: 'বিশ্লেষণ',
  'Part II': 'অংশ II',
  'Long Read': 'দীর্ঘ প্রবন্ধ',
  Humour: 'রসিকতা',
  Trends: 'ট্রেন্ড',
  'Speaking Up': 'মুখ খুললেন',
  'Campus Safety': 'ক্যাম্পাস নিরাপত্তা',
  'Women in Focus': 'নারী প্রসঙ্গ',
  'From Pages to Pixels': 'পৃষ্ঠা থেকে পিক্সেল',
  'Book Review: Nonfiction': 'বই পর্যালোচনা: ননফিকশন',
  'News Analysis': 'সংবাদ বিশ্লেষণ',
  Education: 'শিক্ষা',
  'Campus Life': 'ক্যাম্পাস জীবন',
  'Accessibility Day': 'অ্যাক্সেসিবিলিটি দিবস',
};

export function banglaSectionLabel(article: Article): string {
  const category = localizedCategories('bn').find((c) => c.slug === article.category);
  if (!category) return article.category;
  if (article.subcategory) {
    return category.subcategories.find((s) => s.slug === article.subcategory)?.name ?? article.subcategory;
  }
  return category.name;
}

export function localizeArticle(article: Article, locale: Locale): Article {
  if (locale !== 'bn') return article;
  const bn = articleBn[article.id];
  if (!bn) return article;
  return {
    ...article,
    headline: bn.h,
    prefix: article.prefix ? prefixBn[article.prefix] ?? article.prefix : undefined,
    summary: bn.s,
    body: bnBody(bn.s, article.category),
    image: localizeImage(article.image, locale),
    region: localizeRegion(article.region, locale),
    sectionLabel: banglaSectionLabel(article),
    locale,
  };
}

const authorBn: Record<string, Pick<Author, 'name' | 'role' | 'bio'>> = {
  'nadia-rahman': { name: 'নাদিয়া রহমান', role: 'জ্যেষ্ঠ প্রতিবেদক', bio: 'নাদিয়া শাসনব্যবস্থা, নির্বাচন ও সরকারি প্রতিষ্ঠান নিয়ে লেখেন। তিনি বাংলাদেশের আটটি বিভাগ থেকেই প্রতিবেদন করেছেন।' },
  'tanvir-hossain': { name: 'তানভীর হোসেন', role: 'বাণিজ্য সম্পাদক', bio: 'তানভীর বাণিজ্য, ব্যাংকিং ও রপ্তানি অর্থনীতি নিয়ে লেখেন; নীতি কীভাবে ক্ষুদ্র উদ্যোগকে প্রভাবিত করে, সেদিকে তাঁর বিশেষ নজর।' },
  'farhana-akter': { name: 'ফারহানা আক্তার', role: 'কলামিস্ট', bio: 'ফারহানা একজন জননীতি গবেষক; তাঁর কলামে উন্নয়ন, জেন্ডার ও নগরজীবনের নানা দিক উঠে আসে।' },
  'arif-chowdhury': { name: 'আরিফ চৌধুরী', role: 'ক্রীড়া প্রতিবেদক', bio: 'আরিফ এক দশকের বেশি সময় ধরে বাংলাদেশের ক্রিকেট ও ঘরোয়া ফুটবল নিয়ে কাজ করছেন।' },
  'sumaiya-islam': { name: 'সুমাইয়া ইসলাম', role: 'সংস্কৃতি লেখক', bio: 'সুমাইয়া নাটক, চলচ্চিত্র, সাহিত্য এবং বাঙালি ঐতিহ্য বাঁচিয়ে রাখা মানুষদের নিয়ে লেখেন।' },
  'rafiq-uddin': { name: 'রফিক উদ্দিন', role: 'অতিথি বিশ্লেষক', bio: 'রফিক একজন অর্থনীতিবিদ; রাজস্ব নীতি, জ্বালানি ও আঞ্চলিক যোগাযোগ নিয়ে লেখেন।' },
  'mehnaz-karim': { name: 'মেহনাজ করিম', role: 'পরিবেশ প্রতিবেদক', bio: 'মেহনাজ জলবায়ু অভিযোজন, নদী ও উপকূলীয় জনগোষ্ঠী নিয়ে প্রতিবেদন করেন।' },
  'desk-report': { name: 'TNN ডেস্ক', role: 'স্টাফ', bio: 'প্রতিনিধি ও সংবাদ সংস্থার তথ্যের ভিত্তিতে বার্তাকক্ষের ডেস্কের তৈরি প্রতিবেদন।' },
};

export function localizeAuthor(author: Author, locale: Locale): Author {
  if (locale !== 'bn') return author;
  const bn = authorBn[author.slug];
  return bn ? { ...author, ...bn } : author;
}

/** The credit line of a story, or undefined when its author is unknown. Added authors have one name for both languages. */
export function articleAuthor(article: Article, locale: Locale): Pick<Author, 'slug' | 'name'> | undefined {
  const builtIn = getAuthor(article.authorId);
  if (builtIn) return localizeAuthor(builtIn, locale);
  return article.authorId && article.authorName ? { slug: article.authorId, name: article.authorName } : undefined;
}

export function localizeGallery(gallery: Gallery, locale: Locale): Gallery {
  if (locale !== 'bn') return gallery;
  return {
    ...gallery,
    title: localizeDigits(gallery.title.replace("Today's Gallery", 'আজকের গ্যালারি'), locale),
    summary: 'দেশজুড়ে তোলা দিনের বাছাই করা ছবি।',
    locale,
    cover: localizeImage(gallery.cover, locale),
    photos: gallery.photos.map((photo) => localizeImage(photo, locale)),
  };
}
