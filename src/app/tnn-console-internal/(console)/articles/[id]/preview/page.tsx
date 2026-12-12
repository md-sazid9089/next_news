import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { PreviewScreen } from '@/admin/screens/PreviewScreen';

export const metadata: Metadata = { title: 'Preview article' };

export default async function PreviewArticlePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage('/articles/[id]/preview');
  const { id } = await params;
  return <PreviewScreen id={id} />;
}
