import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { QueueScreen } from '@/admin/screens/QueueScreen';

export const metadata: Metadata = { title: 'Publishing Queue' };

export default async function QueuePage() {
  await requirePage('/queue');
  return <QueueScreen />;
}
