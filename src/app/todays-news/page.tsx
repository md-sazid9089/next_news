import type { Metadata } from 'next';
import { ListingPage } from '@/components/pages/ListingPage';
import { getLatest } from '@/lib/articles';
import { formatLongDate, isSameEditionDay } from '@/lib/edition';

export const metadata: Metadata = { title: "Today's News" };

export default function TodaysNewsPage() {
  const today = getLatest().filter((a) => isSameEditionDay(a.publishedAt));
  return <ListingPage title="Today's News" intro={formatLongDate()} articles={today} />;
}
