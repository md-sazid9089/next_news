import type { Metadata } from 'next';
import { EditorScreen } from '@/admin/screens/EditorScreen';

export const metadata: Metadata = { title: 'Edit article' };

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditorScreen id={id} />;
}
