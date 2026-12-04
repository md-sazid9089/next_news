import type { Metadata } from 'next';
import { ListingPage } from '@/components/pages/ListingPage';
import { homepage } from '@/data/homepage';
import { getArticles, getLatest } from '@/lib/articles';

export const metadata: Metadata = { title: 'Top News Center' };

export default function TopNewsCenterPage() {
  const top = getArticles([...homepage.topNews, ...homepage.carousel]);
  const ids = new Set(top.map((a) => a.id));
  const rest = getLatest(40).filter((a) => !ids.has(a.id) && a.type !== 'video');
  return <ListingPage title="Top News" intro="The latest headlines, updated through the day." articles={[...top, ...rest].slice(0, 30)} />;
}
