import { ListingPage } from '@/components/pages/ListingPage';
import { getLatest } from '@/lib/articles';
import { formatLongDate, isSameEditionDay } from '@/lib/edition';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({ title: "Today's News", path: '/todays-news' });

export default function TodaysNewsPage() {
  const today = getLatest().filter((a) => isSameEditionDay(a.publishedAt));
  return <ListingPage title="Today's News" intro={formatLongDate()} articles={today} />;
}
