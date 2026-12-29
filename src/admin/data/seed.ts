import { ads } from '@/data/advertisements';
import { articles } from '@/data/articles';
import { authors } from '@/data/authors';
import { categories } from '@/data/categories';
import { galleries } from '@/data/galleries';
import { homepage } from '@/data/homepage';
import { articleBn } from '@/i18n/articleBn';
import { bnBody } from '@/i18n/content/body';
import { localizedCategories } from '@/i18n/content';
import { brand } from '@/config/brand';
import type {
  ActivityEntry,
  AddedAuthor,
  AdPlacement,
  AdminArticle,
  AdminCategory,
  AdminTag,
  ArticleSeo,
  ArticleStatus,
  ArticleVersion,
  Campaign,
  HomepageConfig,
  HomepageSection,
  Lang,
  MediaAsset,
  SiteSettings,
} from '../types';

/**
 * Builds the in-memory newsroom database from the public site's read-only
 * demo data. Nothing here writes back to `src/data`.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const toHtml = (paragraphs: string[]) => paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('');

function seo(headline: string, excerpt: string, slug: string, path: string): ArticleSeo {
  return {
    metaTitle: headline.slice(0, 60),
    metaDescription: excerpt.slice(0, 160),
    slug,
    canonicalUrl: `${brand.siteUrl}${path}`,
    ogTitle: headline,
    ogDescription: excerpt,
    noIndex: false,
  };
}

function articlePath(category: string, subcategory: string | undefined, slug: string, lang: Lang) {
  const base = subcategory ? `/${category}/${subcategory}/news/${slug}` : `/${category}/news/${slug}`;
  return lang === 'bn' ? `/bn${base}` : base;
}

function version(lang: Lang, headline: string, excerpt: string, body: string[], status: ArticleStatus, at: string, slug: string, category: string, sub?: string, extra: Partial<ArticleVersion> = {}): ArticleVersion {
  return {
    headline,
    excerpt,
    body: toHtml(body),
    status,
    publishedAt: status === 'published' ? at : undefined,
    updatedAt: at,
    seo: seo(headline, excerpt, slug, articlePath(category, sub, slug, lang)),
    ...extra,
  };
}

const TAGS: AdminTag[] = [
  { slug: 'elections', name: 'Elections', nameBn: 'নির্বাচন' },
  { slug: 'climate', name: 'Climate', nameBn: 'জলবায়ু' },
  { slug: 'exports', name: 'Exports', nameBn: 'রপ্তানি' },
  { slug: 'banking', name: 'Banking', nameBn: 'ব্যাংকিং' },
  { slug: 'transport', name: 'Transport', nameBn: 'পরিবহন' },
  { slug: 'cricket', name: 'Cricket', nameBn: 'ক্রিকেট' },
  { slug: 'football', name: 'Football', nameBn: 'ফুটবল' },
  { slug: 'health', name: 'Health', nameBn: 'স্বাস্থ্য' },
  { slug: 'education', name: 'Education', nameBn: 'শিক্ষা' },
  { slug: 'technology', name: 'Technology', nameBn: 'প্রযুক্তি' },
  { slug: 'rivers', name: 'Rivers', nameBn: 'নদী' },
  { slug: 'culture', name: 'Culture', nameBn: 'সংস্কৃতি' },
  { slug: 'dhaka', name: 'Dhaka', nameBn: 'ঢাকা' },
  { slug: 'garments', name: 'Garments', nameBn: 'পোশাকশিল্প' },
  { slug: 'explainer', name: 'Explainer', nameBn: 'ব্যাখ্যা' },
];

function tagsFor(text: string, category: string, sub?: string): string[] {
  const t = text.toLowerCase();
  const out = new Set<string>();
  if (/election|voter|diaspora/.test(t)) out.add('elections');
  if (/climate|flood|cyclone|salinity|heat|embankment/.test(t)) out.add('climate');
  if (/export|tariff|trade/.test(t)) out.add('exports');
  if (/bank|bond|forex|ipo/.test(t)) out.add('banking');
  if (/metro|rail|ferry|port|terminal|airport/.test(t)) out.add('transport');
  if (/river|meghna|fishermen|boat/.test(t)) out.add('rivers');
  if (/garment|factory|factories/.test(t)) out.add('garments');
  if (/dhaka/.test(t)) out.add('dhaka');
  if (sub === 'cricket') out.add('cricket');
  if (sub === 'football') out.add('football');
  if (sub === 'healthcare' || /hospital|antibiotic|maternal/.test(t)) out.add('health');
  if (sub === 'education' || /school|university|students/.test(t)) out.add('education');
  if (sub === 'technology' || /\bai\b|chip|encryption|app/.test(t)) out.add('technology');
  if (category === 'culture') out.add('culture');
  if (/explainer|explained/.test(t)) out.add('explainer');
  return [...out].slice(0, 4);
}

function siteArticles(): AdminArticle[] {
  return articles.map((a) => {
    const bn = articleBn[a.id];
    const versions: AdminArticle['versions'] = {
      en: version('en', a.headline, a.summary, a.body, 'published', a.publishedAt, a.slug, a.category, a.subcategory),
    };
    if (bn) versions.bn = version('bn', bn.h, bn.s, bnBody(bn.s, a.category), 'published', a.publishedAt, a.slug, a.category, a.subcategory);
    return {
      id: a.id,
      type: a.type,
      category: a.category,
      subcategory: a.subcategory,
      tags: tagsFor(`${a.headline} ${a.summary}`, a.category, a.subcategory),
      authorId: a.authorId ?? 'desk-report',
      prefix: a.prefix,
      image: a.type === 'video' && !a.image.src ? null : {
        src: a.image.src,
        alt: a.image.alt,
        caption: a.image.caption ?? '',
        credit: 'AI-generated illustration / TNN demo',
      },
      versions,
      createdAt: a.publishedAt,
      updatedAt: a.updatedAt ?? a.publishedAt,
      origin: 'site',
    };
  });
}

/** Admin-only working copies that exercise every workflow state. */
function newsroomArticles(now: number): AdminArticle[] {
  const iso = (offset: number) => new Date(now + offset).toISOString();
  const make = (id: string, data: Omit<AdminArticle, 'id' | 'createdAt' | 'updatedAt' | 'origin'>, updatedOffset: number): AdminArticle => ({
    id,
    ...data,
    createdAt: iso(updatedOffset - 2 * DAY),
    updatedAt: iso(updatedOffset),
    origin: 'newsroom',
  });
  const body = (lead: string) => [lead, /[\u0980-\u09FF]/.test(lead) ? 'প্রতিবেদন চলছে। প্রকাশের আগে সাক্ষাৎকার, তথ্য ও যাচাই করা সময়রেখা যোগ করা হবে।' : 'Reporting continues. This working draft will be expanded with interviews, data and a verified timeline before publication.'];
  return [
    make('n1', {
      type: 'news', category: 'news', subcategory: 'environment', tags: ['climate', 'rivers'], authorId: 'mehnaz-karim',
      image: { src: '/images/photos/river.jpg', alt: 'Wooden passenger boats and a cargo barge on a wide river', caption: 'River traffic near Chandpur.', credit: 'AI-generated illustration / TNN demo' },
      versions: {
        en: version('en', 'Padma erosion swallows two more villages as dry season begins', 'Families in Shariatpur say they have moved their homes three times in five years.', body('Families in Shariatpur say they have moved their homes three times in five years.'), 'ready', iso(-3 * HOUR), 'padma-erosion-swallows-two-more-villages', 'news', 'environment'),
        bn: version('bn', 'শুষ্ক মৌসুমের শুরুতেই পদ্মার ভাঙনে বিলীন আরও দুই গ্রাম', 'শরীয়তপুরের পরিবারগুলো বলছে, পাঁচ বছরে তারা তিনবার ঘর সরিয়েছে।', body('শরীয়তপুরের পরিবারগুলো বলছে, পাঁচ বছরে তারা তিনবার ঘর সরিয়েছে।'), 'draft', iso(-2 * HOUR), 'padma-erosion-swallows-two-more-villages', 'news', 'environment'),
      },
    }, -2 * HOUR),
    make('n2', {
      type: 'analysis', category: 'business', subcategory: 'economy', tags: ['banking'], authorId: 'tanvir-hossain', prefix: 'Analysis',
      image: { src: '/images/photos/conference.jpg', alt: 'Officials seated at a conference table with microphones', caption: 'Monetary policy briefing.', credit: 'AI-generated illustration / TNN demo' },
      versions: {
        en: version('en', 'What a half-point rate cut would mean for small borrowers', 'Lenders say cheaper credit will take months to reach SMEs.', body('Lenders say cheaper credit will take months to reach SMEs.'), 'scheduled', iso(-6 * HOUR), 'what-a-half-point-rate-cut-would-mean', 'business', 'economy', { scheduledFor: iso(20 * HOUR) }),
        bn: version('bn', 'সুদের হার আধা শতাংশ কমলে ছোট ঋণগ্রহীতাদের কী হবে', 'ঋণদাতারা বলছেন, সস্তা ঋণ এসএমইদের কাছে পৌঁছাতে কয়েক মাস লাগবে।', body('ঋণদাতারা বলছেন, সস্তা ঋণ এসএমইদের কাছে পৌঁছাতে কয়েক মাস লাগবে।'), 'scheduled', iso(-5 * HOUR), 'what-a-half-point-rate-cut-would-mean', 'business', 'economy', { scheduledFor: iso(20 * HOUR) }),
      },
    }, -5 * HOUR),
    make('n3', {
      type: 'news', category: 'sports', subcategory: 'cricket', tags: ['cricket'], authorId: 'arif-chowdhury',
      image: null,
      versions: {
        en: version('en', 'Selectors weigh recall for veteran opener ahead of Sri Lanka tour', 'A strong domestic season has reopened the debate at the top of the order.', body('A strong domestic season has reopened the debate at the top of the order.'), 'draft', iso(-40 * 60_000), 'selectors-weigh-recall-for-veteran-opener', 'sports', 'cricket'),
      },
    }, -40 * 60_000),
    make('n4', {
      type: 'feature', category: 'culture', subcategory: 'music', tags: ['culture'], authorId: 'sumaiya-islam',
      image: { src: '/images/photos/theatre.jpg', alt: '', caption: '', credit: '' },
      versions: {
        en: version('en', 'The last harmonium repair shop in Old Dhaka', 'A third-generation craftsman keeps an instrument alive for a new wave of musicians.', body('A third-generation craftsman keeps an instrument alive for a new wave of musicians.'), 'draft', iso(-1 * DAY), 'the-last-harmonium-repair-shop', 'culture', 'music', { seo: { ...seo('', '', 'the-last-harmonium-repair-shop', '/culture/music/news/the-last-harmonium-repair-shop'), metaDescription: '' } }),
      },
    }, -1 * DAY),
    make('n5', {
      type: 'news', category: 'news', subcategory: 'technology', tags: ['technology'], authorId: 'nadia-rahman',
      image: { src: '/images/photos/phone.jpg', alt: 'Hands holding a smartphone showing a warning alert', caption: 'A phishing alert on a smartphone.', credit: 'AI-generated illustration / TNN demo' },
      versions: {
        en: version('en', 'Mobile banking fraud complaints double in a year, regulator says', 'Most cases involve one-time passwords shared over the phone.', body('Most cases involve one-time passwords shared over the phone.'), 'scheduled', iso(-10 * HOUR), 'mobile-banking-fraud-complaints-double', 'news', 'technology', { scheduledFor: iso(-30 * 60_000) }),
        bn: version('bn', 'এক বছরে মোবাইল ব্যাংকিং প্রতারণার অভিযোগ দ্বিগুণ, জানাল নিয়ন্ত্রক সংস্থা', 'বেশিরভাগ ঘটনায় ফোনে ওয়ান-টাইম পাসওয়ার্ড জানিয়ে দেওয়া হয়েছে।', body('বেশিরভাগ ঘটনায় ফোনে ওয়ান-টাইম পাসওয়ার্ড জানিয়ে দেওয়া হয়েছে।'), 'ready', iso(-9 * HOUR), 'mobile-banking-fraud-complaints-double', 'news', 'technology'),
      },
    }, -9 * HOUR),
    make('n6', {
      type: 'opinion', category: 'opinion', subcategory: 'editorial', tags: ['transport', 'dhaka'], authorId: 'desk-report',
      image: { src: '/images/photos/street.jpg', alt: 'Rickshaws and buses on a busy Dhaka street under a monsoon sky', caption: 'Evening traffic in Dhaka.', credit: 'AI-generated illustration / TNN demo' },
      versions: {
        en: version('en', 'Dhaka needs bus reform before another flyover', 'Road space is not the problem; route planning is.', body('Road space is not the problem; route planning is.'), 'ready', iso(-4 * HOUR), 'dhaka-needs-bus-reform-before-another-flyover', 'opinion', 'editorial'),
      },
    }, -4 * HOUR),
    make('n7', {
      type: 'news', category: 'youth', subcategory: 'campus', tags: ['education'], authorId: 'farhana-akter',
      image: { src: '/images/photos/campus.jpg', alt: 'Students walking across a red brick university campus', caption: 'Morning on campus.', credit: 'AI-generated illustration / TNN demo' },
      versions: {
        bn: version('bn', 'হলে আসন সংকট: ভোগান্তিতে প্রথম বর্ষের শিক্ষার্থীরা', 'অনেক শিক্ষার্থী ক্যাম্পাসের বাইরে বেশি ভাড়ায় মেসে থাকছেন।', body('অনেক শিক্ষার্থী ক্যাম্পাসের বাইরে বেশি ভাড়ায় মেসে থাকছেন।'), 'draft', iso(-7 * HOUR), 'hall-seat-shortage-first-year-students', 'youth', 'campus'),
      },
    }, -7 * HOUR),
  ];
}

function media(list: AdminArticle[], now: number): MediaAsset[] {
  const photos = ['port', 'street', 'garment', 'cricket', 'paddy', 'conference', 'river', 'football', 'theatre', 'campus', 'phone', 'fog'];
  const usage = (src: string) => list.filter((a) => a.image?.src.replace('-bw', '') === src).map((a) => a.id);
  const images: MediaAsset[] = photos.flatMap((key, i) => {
    const src = `/images/photos/${key}.jpg`;
    const sample = articles.find((a) => a.image.src === src);
    const alt = sample?.image.alt ?? key;
    return [
      { id: `img-${key}`, kind: 'image' as const, title: `${key}.jpg`, src, thumb: src, alt, caption: `${alt}.`, credit: 'AI-generated illustration / TNN demo', width: 1600, height: 1067, sizeKb: 180 + i * 23, format: 'JPEG', uploadedAt: new Date(now - (i + 3) * DAY).toISOString(), usedIn: usage(src) },
      { id: `img-${key}-bw`, kind: 'image' as const, title: `${key}-bw.jpg`, src: `/images/photos/${key}-bw.jpg`, thumb: `/images/photos/${key}-bw.jpg`, alt: `${alt} (black and white)`, caption: '', credit: 'AI-generated illustration / TNN demo', width: 1600, height: 1067, sizeKb: 120 + i * 17, format: 'JPEG', uploadedAt: new Date(now - (i + 3) * DAY).toISOString(), usedIn: list.filter((a) => a.image?.src === `/images/photos/${key}-bw.jpg`).map((a) => a.id) },
    ];
  });
  const videos: MediaAsset[] = list.filter((a) => a.type === 'video').map((a, i) => ({
    id: `vid-${a.id}`, kind: 'video', title: a.versions.en?.headline ?? a.id, src: a.image?.src ?? '', thumb: a.image?.src ?? '', alt: a.image?.alt ?? '', caption: a.image?.caption ?? '', credit: 'Next Multimedia', width: 1920, height: 1080, sizeKb: 48_000 + i * 9_000, format: 'MP4 (H.264)', duration: articles.find((x) => x.id === a.id)?.duration ?? '03:00', uploadedAt: a.createdAt, usedIn: [a.id],
  }));
  videos.push({ id: 'vid-header-banner', kind: 'video', title: 'header-banner.mp4', src: '/branding/header-banner-poster.webp', thumb: '/branding/header-banner-poster.webp', alt: 'The Next News animated header banner', caption: 'Site-wide animated banner', credit: 'TNN brand team', width: 2500, height: 250, sizeKb: 640, format: 'MP4 / WebM', duration: '00:08', uploadedAt: new Date(now - 4 * DAY).toISOString(), usedIn: ['Site header'] });
  const gal: MediaAsset[] = galleries.map((g) => ({
    id: `gal-${g.id}`, kind: 'gallery', title: g.title, src: g.cover.src, thumb: g.cover.src, alt: g.cover.alt, caption: g.summary, credit: 'TNN photo desk', width: 1600, height: 1067, sizeKb: g.photos.length * 190, format: 'Gallery', photoCount: g.photos.length, uploadedAt: g.publishedAt, usedIn: ['In Pictures'],
  }));
  return [...images, ...videos, ...gal];
}

function categoryTree(): AdminCategory[] {
  const bn = localizedCategories('bn');
  return categories.map((c) => {
    const b = bn.find((x) => x.slug === c.slug);
    return {
      slug: c.slug, name: c.name, nameBn: b?.name ?? c.name, description: c.description, inMainNav: c.inMainNav,
      subcategories: c.subcategories.map((s) => ({ slug: s.slug, name: s.name, nameBn: b?.subcategories.find((x) => x.slug === s.slug)?.name ?? s.name })),
    };
  });
}

export const PLACEMENTS: AdPlacement[] = [
  { id: 'home-rail', name: 'Homepage rail', location: 'Homepage — right column (3 units)', size: '300 × 250', device: 'desktop' },
  { id: 'home-campaign', name: 'Homepage campaign strip', location: 'Homepage — below opening grid', size: '1520 × 100 / 732 × 196', device: 'all' },
  { id: 'spotlight-side', name: 'Spotlight sidebar', location: 'Homepage — Spotlight column', size: '300 × 250', device: 'desktop' },
  { id: 'spotlight-video', name: 'YouTube · Standard', location: 'Spotlight right sidebar', size: '16:9', device: 'all' },
  { id: 'after-spotlight-video', name: 'YouTube · Premium', location: 'After Spotlight, before Opinion', size: '16:9', device: 'all' },
  { id: 'article-rail', name: 'Article rail', location: 'Article pages — right rail', size: '300 × 250', device: 'desktop' },
  { id: 'multimedia-banner', name: 'Next Multimedia banner', location: 'Homepage — multimedia panel', size: '1600 × 272', device: 'all' },
];

function campaigns(now: number): Campaign[] {
  const iso = (d: number) => new Date(now + d * DAY).toISOString();
  return [
    { id: 'cmp-bank', name: 'Savings week', advertiser: 'Meghna Savings Bank', placementId: 'home-rail', creativeSrc: ads.rail1.src, href: '/advertisement', startsAt: iso(-12), endsAt: iso(18), sponsored: false, paused: false, impressions: 184_220, clicks: 1_310 },
    { id: 'cmp-cable', name: 'Fire-resistant cables', advertiser: 'Bijoy Cables', placementId: 'home-rail', creativeSrc: ads.rail2.src, href: '/advertisement', startsAt: iso(-30), endsAt: iso(-2), sponsored: false, paused: false, impressions: 402_118, clicks: 2_904 },
    { id: 'cmp-university', name: 'Spring admissions', advertiser: 'Eastbank University', placementId: 'article-rail', creativeSrc: ads.rail3.src, href: '/advertisement', startsAt: iso(-5), endsAt: iso(25), sponsored: false, paused: false, impressions: 96_540, clicks: 812 },
    { id: 'cmp-property', name: 'Lakeview launch', advertiser: 'Lakeview Properties', placementId: 'spotlight-side', creativeSrc: ads.spotlight1.src, href: '/advertisement', startsAt: iso(3), endsAt: iso(33), sponsored: false, paused: false, impressions: 0, clicks: 0 },
    { id: 'cmp-summit', name: 'Women in Leadership Summit', advertiser: 'TNN Events', placementId: 'spotlight-side', creativeSrc: ads.spotlight2.src, href: '/conference-hall', startsAt: iso(-8), endsAt: iso(6), sponsored: true, paused: false, impressions: 71_003, clicks: 1_120 },
    { id: 'cmp-16days', name: '16 days against gender-based violence', advertiser: 'Public service campaign', placementId: 'home-campaign', creativeSrc: ads.campaign.src, href: '/opinion', startsAt: iso(-9), endsAt: iso(7), sponsored: true, paused: true, impressions: 233_870, clicks: 3_402 },
    { id: 'cmp-multimedia', name: 'Watch Next Multimedia', advertiser: 'TNN (house ad)', placementId: 'multimedia-banner', creativeSrc: ads.multimedia.src, href: '/next-multimedia', startsAt: iso(-60), endsAt: iso(120), sponsored: false, paused: false, impressions: 510_442, clicks: 6_013 },
  ];
}

const slot = (id: string, label: string, articleId: string | null, role: 'lead' | 'secondary' | 'standard' = 'standard') => ({ id, label, articleId, role });
const enabledBoth = { en: true, bn: true };

function homepageConfig(now: number): HomepageConfig {
  const list = (prefix: string, label: string, ids: readonly string[], role: 'secondary' | 'standard' = 'standard') => ids.map((id, i) => slot(`${prefix}-${i + 1}`, `${label} ${i + 1}`, id, role));
  const s: HomepageSection[] = [
    { id: 'masthead', name: 'Header stories', description: 'Two compact stories beside the masthead (desktop).', kind: 'stories', enabled: enabledBoth, devices: { desktop: true, mobile: false }, slots: list('masthead', 'Header story', homepage.mastheadStories) },
    { id: 'top-news', name: 'Top News', description: 'Seven thumbnail stories in the first column.', kind: 'stories', enabled: enabledBoth, devices: { desktop: true, mobile: true }, slots: list('top', 'Top story', homepage.topNews, 'secondary') },
    { id: 'lead', name: 'Lead story', description: 'The most prominent story on the homepage.', kind: 'stories', enabled: enabledBoth, devices: { desktop: true, mobile: true }, slots: [slot('lead-1', 'Lead story', homepage.lead, 'lead')] },
    { id: 'carousel', name: 'Lead carousel', description: 'Five secondary stories under the lead, two visible at a time.', kind: 'stories', enabled: enabledBoth, devices: { desktop: true, mobile: true }, slots: list('carousel', 'Slide', homepage.carousel, 'secondary') },
    { id: 'supporting', name: 'Supporting stories', description: 'Two image stories and two text-only opinion pieces.', kind: 'stories', enabled: enabledBoth, devices: { desktop: true, mobile: true }, slots: [...list('support-img', 'Image story', homepage.supporting.withImage), ...list('support-text', 'Text story', homepage.supporting.textOnly)] },
    { id: 'campaign', name: 'Campaign banner', description: 'Full-width campaign strip managed in Advertisements.', kind: 'module', enabled: enabledBoth, devices: { desktop: true, mobile: true }, slots: [] },
    { id: 'spotlight', name: 'Spotlight', description: 'Two large and four small stories with an ad column.', kind: 'stories', enabled: enabledBoth, devices: { desktop: true, mobile: true }, slots: [...list('spot-large', 'Large', homepage.spotlight.large, 'secondary'), ...list('spot-small', 'Small', homepage.spotlight.small)] },
    { id: 'columns', name: 'Section columns', description: 'Opinion, Business, Sports and Entertainment columns.', kind: 'stories', enabled: enabledBoth, devices: { desktop: true, mobile: true }, slots: homepage.categoryColumns.flatMap((c) => list(`col-${c.titleKey}`, c.title, c.ids)) },
    { id: 'feature', name: 'Feature', description: 'Four columns, each a tall overlay feature and two text stories.', kind: 'stories', enabled: enabledBoth, devices: { desktop: true, mobile: true }, slots: homepage.feature.flatMap((ids, i) => list(`feature-${i + 1}`, `Column ${i + 1} ·`, ids)) },
    { id: 'regional', name: 'News From Your Area', description: 'Division and district search bar.', kind: 'module', enabled: enabledBoth, devices: { desktop: true, mobile: true }, slots: [] },
    { id: 'editors-pick', name: "Editor's Pick & Slow Reads", description: 'Tabbed numbered lists.', kind: 'stories', enabled: enabledBoth, devices: { desktop: true, mobile: true }, slots: [...list('pick', "Editor's Pick", homepage.editorsPick), ...list('slow', 'Slow Read', homepage.slowReads)] },
    { id: 'multimedia', name: 'Next Multimedia', description: 'Video panel beside Editor’s Pick.', kind: 'stories', enabled: enabledBoth, devices: { desktop: true, mobile: true }, slots: list('video', 'Video', homepage.multimedia) },
    { id: 'missed', name: 'In Case You Missed It', description: 'Lead, two companions and two rows of five.', kind: 'stories', enabled: enabledBoth, devices: { desktop: true, mobile: true }, slots: [slot('missed-lead', 'Lead', homepage.missed.lead, 'secondary'), ...list('missed-beside', 'Beside', homepage.missed.beside), ...list('missed-img', 'Image row', homepage.missed.imageRow), ...list('missed-text', 'Text row', homepage.missed.textRow)] },
    { id: 'pictures', name: 'In Pictures', description: 'Photo gallery mosaic (managed in Media Library).', kind: 'module', enabled: enabledBoth, devices: { desktop: true, mobile: true }, slots: [] },
  ];
  const order = s.map((x) => x.id);
  return {
    desktopOrder: order,
    mobileOrder: ['lead', 'carousel', 'top-news', 'supporting', 'campaign', 'spotlight', 'columns', 'feature', 'regional', 'editors-pick', 'multimedia', 'missed', 'pictures', 'masthead'],
    sections: Object.fromEntries(s.map((x) => [x.id, x])),
    updatedAt: new Date(now - 3 * HOUR).toISOString(),
    publishedAt: new Date(now - 3 * HOUR).toISOString(),
  };
}

function settings(): SiteSettings {
  return {
    siteName: brand.name,
    tagline: brand.tagline,
    canonicalBase: brand.siteUrl,
    titleTemplate: `%s | ${brand.name}`,
    defaultOgImage: brand.logo.ogImage,
    twitterHandle: '@thenextnews24',
    facebookUrl: brand.social.facebook,
    xUrl: brand.social.x,
    contactEmail: brand.contactEmail,
    timezone: 'Asia/Dhaka',
    defaultLanguage: 'en',
    articlesPerPage: 20,
    allowIndexing: false,
    showDemoDisclaimer: true,
    seo: {
      en: { title: `${brand.name} — ${brand.tagline}`, description: brand.description, keywords: 'Bangladesh news, Dhaka, business, sports, opinion', ogLocale: 'en_US' },
      bn: { title: `${brand.name} — শিরোনামের বাইরে`, description: 'The Next News একটি ডিজিটাল সংবাদ প্ল্যাটফর্ম, যা ইংরেজি ও বাংলায় সময়োপযোগী সংবাদ, গভীর বিশ্লেষণ এবং গুরুত্বপূর্ণ গল্প পৌঁছে দেয়।', keywords: 'বাংলাদেশ, সংবাদ, ঢাকা, বাণিজ্য, খেলাধুলা', ogLocale: 'bn_BD' },
    },
  };
}

function activity(list: AdminArticle[], now: number): ActivityEntry[] {
  const at = (m: number) => new Date(now - m * 60_000).toISOString();
  const h = (id: string, lang: Lang = 'en') => list.find((a) => a.id === id)?.versions[lang]?.headline ?? id;
  return [
    { id: 'act-1', at: at(40), action: 'created', target: h('n3'), targetId: 'n3', lang: 'en', detail: 'Draft created' },
    { id: 'act-2', at: at(120), action: 'translated', target: h('n1', 'bn'), targetId: 'n1', lang: 'bn', detail: 'Bangla translation started' },
    { id: 'act-3', at: at(180), action: 'homepage', target: 'Homepage', detail: 'Lead story set to “Exporters face a three-year test…”' },
    { id: 'act-4', at: at(240), action: 'updated', target: h('n6'), targetId: 'n6', lang: 'en', detail: 'Marked ready to publish' },
    { id: 'act-5', at: at(300), action: 'scheduled', target: h('n2'), targetId: 'n2', lang: 'en', detail: 'Scheduled for tomorrow 10:00' },
    { id: 'act-6', at: at(420), action: 'published', target: h('t1'), targetId: 't1', lang: 'en', detail: 'Published' },
    { id: 'act-7', at: at(430), action: 'published', target: h('t1', 'bn'), targetId: 't1', lang: 'bn', detail: 'Published' },
    { id: 'act-8', at: at(600), action: 'media', target: 'river.jpg', detail: 'Caption and credit updated' },
    { id: 'act-9', at: at(900), action: 'ads', target: '16 days against gender-based violence', detail: 'Campaign paused' },
    { id: 'act-10', at: at(1500), action: 'settings', target: 'SEO settings', detail: 'Bangla meta description updated' },
  ];
}

export interface MockDatabase {
  articles: AdminArticle[];
  media: MediaAsset[];
  categories: AdminCategory[];
  tags: AdminTag[];
  placements: AdPlacement[];
  campaigns: Campaign[];
  homepage: HomepageConfig;
  settings: SiteSettings;
  activity: ActivityEntry[];
  authors: AddedAuthor[];
}

export function createSeed(now = Date.now()): MockDatabase {
  const list = [...newsroomArticles(now), ...siteArticles()];
  return {
    articles: list,
    media: media(list, now),
    categories: categoryTree(),
    tags: TAGS,
    placements: PLACEMENTS,
    campaigns: campaigns(now),
    homepage: homepageConfig(now),
    settings: settings(),
    activity: activity(list, now),
    authors: [],
  };
}

export { authors };
