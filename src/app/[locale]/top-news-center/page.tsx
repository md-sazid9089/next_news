import { ListingPage } from '@/components/pages/ListingPage';
import { isLocale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { getContent } from '@/lib/content';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  return pageMetadata({ title: t(locale, 'topNewsCenter'), path: '/top-news-center', locale });
}

export default async function TopNewsCenterPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  const content = await getContent(locale);
  const top = [...content.home.topNews, ...content.home.carousel];
  const ids = new Set(top.map((a) => a.id));
  const rest = content.latest(40).filter((a) => !ids.has(a.id) && a.type !== 'video');
  return <ListingPage title={t(locale, 'topNews')} intro={t(locale, 'topNewsIntro')} empty={t(locale, 'noStories')} articles={[...top, ...rest].slice(0, 30)} />;
}
