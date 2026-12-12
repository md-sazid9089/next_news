import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { LanguagesScreen } from '@/admin/screens/LanguagesScreen';

export const metadata: Metadata = { title: 'Language Manager' };

export default async function LanguagesPage({ searchParams }: { searchParams: Promise<{ article?: string }> }) {
  await requirePage('/languages');
  const { article } = await searchParams;
  return <LanguagesScreen key={article ?? 'list'} initialArticle={article && /^[a-z0-9-]{1,40}$/i.test(article) ? article : undefined} />;
}
