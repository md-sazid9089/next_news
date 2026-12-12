import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { ArticlesScreen } from '@/admin/screens/ArticlesScreen';
import { ARTICLE_STATUSES, type ArticleQuery } from '@/admin/types';

export const metadata: Metadata = { title: 'News & Articles' };

export default async function ArticlesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requirePage('/articles');
  const { status } = await searchParams;
  const initial = status === 'attention' || (ARTICLE_STATUSES as readonly string[]).includes(status ?? '') ? (status as ArticleQuery['status']) : undefined;
  return <ArticlesScreen key={initial ?? 'all'} initialStatus={initial} />;
}
