import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { EditorScreen } from '@/admin/screens/EditorScreen';

export const metadata: Metadata = { title: 'Edit article' };

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage('/articles/[id]');
  const { id } = await params;
  return <EditorScreen id={id} />;
}
