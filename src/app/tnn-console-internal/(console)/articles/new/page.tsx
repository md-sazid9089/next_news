import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { EditorScreen } from '@/admin/screens/EditorScreen';

export const metadata: Metadata = { title: 'New article' };

export default async function NewArticlePage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  await requirePage('/articles/new');
  const { lang } = await searchParams;
  return <EditorScreen initialLang={lang === 'bn' ? 'bn' : 'en'} />;
}
