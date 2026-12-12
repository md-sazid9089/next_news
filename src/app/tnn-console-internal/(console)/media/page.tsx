import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { MediaScreen } from '@/admin/screens/MediaScreen';

export const metadata: Metadata = { title: 'Media Library' };

export default async function Page() {
  await requirePage('/media');
  return <MediaScreen />;
}
