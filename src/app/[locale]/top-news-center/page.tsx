import { ListingPage } from '@/components/pages/ListingPage';
import { homepage } from '@/data/homepage';
import { isLocale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { getArticles, getLatest } from '@/lib/articles';
import { pageMetadata } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  return pageMetadata({ title: t(locale, 'topNewsCenter'), path: '/top-news-center', locale });
}

export default async function TopNewsCenterPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  const top = getArticles([...homepage.topNews, ...homepage.carousel], locale);
  const ids = new Set(top.map((a) => a.id));
  const rest = getLatest(40, locale).filter((a) => !ids.has(a.id) && a.type !== 'video');
  return <ListingPage title={t(locale, 'topNews')} intro={t(locale, 'topNewsIntro')} empty={t(locale, 'noStories')} articles={[...top, ...rest].slice(0, 30)} />;
}
