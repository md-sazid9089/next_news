import type { Metadata } from 'next';
import { AdsScreen } from '@/admin/screens/AdsScreen';

export const metadata: Metadata = { title: 'Advertisements' };

export default function Page() {
  return <AdsScreen />;
}
