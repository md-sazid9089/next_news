import { ListingPage } from '@/components/pages/ListingPage';
import { isLocale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { getContent } from '@/lib/content';
import { formatLongDate, isSameEditionDay } from '@/lib/edition';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  return pageMetadata({ title: t(locale, 'todaysNewsPage'), path: '/todays-news', locale });
}

export default async function TodaysNewsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  const content = await getContent(locale);
  const fresh = content.latest().filter((a) => isSameEditionDay(a.publishedAt));
  // On a quiet day show the most recent stories instead of an empty page.
  const today = fresh.length ? fresh : content.latest(20);
  return <ListingPage title={t(locale, 'todaysNewsPage')} intro={formatLongDate(undefined, locale)} empty={t(locale, 'noStories')} articles={today} />;
}
