import type { Metadata } from 'next';
import { MediaScreen } from '@/admin/screens/MediaScreen';

export const metadata: Metadata = { title: 'Media Library' };

export default function Page() {
  return <MediaScreen />;
}
