import type { Metadata } from 'next';
import { QueueScreen } from '@/admin/screens/QueueScreen';

export const metadata: Metadata = { title: 'Publishing Queue' };

export default function QueuePage() {
  return <QueueScreen />;
}
