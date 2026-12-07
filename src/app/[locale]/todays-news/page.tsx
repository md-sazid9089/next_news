import { ListingPage } from '@/components/pages/ListingPage';
import { isLocale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { getLatest } from '@/lib/articles';
import { formatLongDate, isSameEditionDay } from '@/lib/edition';
import { pageMetadata } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  return pageMetadata({ title: t(locale, 'todaysNewsPage'), path: '/todays-news', locale });
}

export default async function TodaysNewsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  const today = getLatest(undefined, locale).filter((a) => isSameEditionDay(a.publishedAt));
  return <ListingPage title={t(locale, 'todaysNewsPage')} intro={formatLongDate(undefined, locale)} empty={t(locale, 'noStories')} articles={today} />;
}
