import { brand } from '@/config/brand';
import type { Category } from '@/types/category';

/** Category tree follows the navigation order observed on the reference site. */
export const categories: Category[] = [
  {
    slug: 'news',
    name: 'News',
    description: 'Breaking news, national affairs and reporting from across Bangladesh and the world.',
    inMainNav: true,
    subcategories: [
      { slug: 'politics', name: 'Politics' },
      { slug: 'governance', name: 'Governance' },
      { slug: 'crime-justice', name: 'Crime and Justice' },
      { slug: 'accidents-fires', name: 'Accidents and Fires' },
      { slug: 'technology', name: 'Technology' },
      { slug: 'education', name: 'Education' },
      { slug: 'healthcare', name: 'Healthcare' },
      { slug: 'environment', name: 'Environment' },
      { slug: 'world', name: 'World' },
      { slug: 'bangladesh', name: 'Bangladesh' },
    ],
  },
  {
    slug: 'opinion',
    name: 'Opinion',
    description: 'Editorials, columns, interviews and tributes.',
    inMainNav: true,
    subcategories: [
      { slug: 'editorial', name: 'Editorial' },
      { slug: 'views', name: 'Views' },
      { slug: 'interviews', name: 'Interviews' },
      { slug: 'tribute', name: 'Tribute' },
    ],
  },
  {
    slug: 'business',
    name: 'Business',
    description: 'Economy, markets, industry and enterprise.',
    inMainNav: true,
    subcategories: [
      { slug: 'economy', name: 'Economy' },
      { slug: 'agriculture', name: 'Agriculture' },
      { slug: 'industry', name: 'Industry' },
      { slug: 'startups', name: 'Startups' },
      { slug: 'global-economy', name: 'Global Economy' },
    ],
  },
  {
    slug: 'sports',
    name: 'Sports',
    description: 'Cricket, football, tennis and more.',
    inMainNav: true,
    subcategories: [
      { slug: 'cricket', name: 'Cricket' },
      { slug: 'football', name: 'Football' },
      { slug: 'tennis', name: 'Tennis' },
      { slug: 'other-sports', name: 'Other Sports' },
    ],
  },
  {
    slug: 'lifestyle',
    name: 'Lifestyle',
    description: 'Fashion, relationships, wellness, food and travel.',
    inMainNav: true,
    subcategories: [
      { slug: 'fashion', name: 'Fashion' },
      { slug: 'relationships-family', name: 'Relationships' },
      { slug: 'health-wellness', name: 'Health and Wellness' },
      { slug: 'food-recipes', name: 'Food and Recipe' },
      { slug: 'travel-leisure', name: 'Travel and Leisure' },
      { slug: 'life-living', name: 'Life & Living' },
    ],
  },
  {
    slug: 'culture',
    name: 'Culture',
    description: 'Entertainment, books, heritage, film, music and the arts.',
    inMainNav: true,
    subcategories: [
      { slug: 'entertainment', name: 'Entertainment' },
      { slug: 'books-literature', name: 'Books and Literature' },
      { slug: 'heritage', name: 'Heritage' },
      { slug: 'tv-film', name: 'TV & Film' },
      { slug: 'music', name: 'Music' },
      { slug: 'theatre-arts', name: 'Theatre & Arts' },
    ],
  },
  {
    slug: 'slow-reads',
    name: 'Slow Reads',
    description: 'Long-form reporting, analysis and reflective essays.',
    inMainNav: true,
    subcategories: [
      { slug: 'in-focus', name: 'In Focus' },
      { slug: 'geopolitical-insights', name: 'Geopolitical Insights' },
      { slug: 'big-picture', name: 'Big Picture' },
      { slug: 'wisdom', name: 'Wisdom' },
      { slug: 'unheard-voices', name: 'Unheard Voices' },
    ],
  },
  {
    slug: 'youth',
    name: 'Youth',
    description: 'Academics, careers, campus life and pop culture.',
    inMainNav: true,
    subcategories: [
      { slug: 'academics', name: 'Academics' },
      { slug: 'career-skills', name: 'Career and Skills' },
      { slug: 'campus', name: 'Campus Life' },
      { slug: 'off-campus', name: 'Off Campus' },
      { slug: 'pop-culture', name: 'Pop Culture' },
    ],
  },
  {
    slug: 'tnn-plus',
    name: brand.premiumSectionName,
    description: 'Investigations, roundtables, supplements and special projects.',
    inMainNav: true,
    subcategories: [
      { slug: 'business-plus', name: 'Business +' },
      { slug: 'investigative-stories', name: 'Investigative Stories' },
      { slug: 'roundtables', name: 'Roundtables' },
      { slug: 'supplements', name: 'Supplements' },
      { slug: 'law-our-rights', name: 'Law & Our Rights' },
      { slug: 'my-dhaka', name: 'My Dhaka' },
    ],
  },
  {
    slug: 'next-multimedia',
    name: brand.multimediaName,
    description: 'Video reports, explainers and documentaries.',
    inMainNav: false,
    subcategories: [
      { slug: 'videos', name: 'Videos' },
      { slug: 'explainers', name: 'Explainers' },
      { slug: 'documentaries', name: 'Documentaries' },
    ],
  },
];

export const mainNavCategories = categories.filter((c) => c.inMainNav);

export function getCategory(slug: string): Category | undefined {
  return categories.find((c) => c.slug === slug);
}

export function getSubcategory(categorySlug: string, subSlug: string) {
  return getCategory(categorySlug)?.subcategories.find((s) => s.slug === subSlug);
}
