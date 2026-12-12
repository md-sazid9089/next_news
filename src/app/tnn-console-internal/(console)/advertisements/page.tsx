import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { AdsScreen } from '@/admin/screens/AdsScreen';

export const metadata: Metadata = { title: 'Advertisements' };

export default async function Page() {
  await requirePage('/advertisements');
  return <AdsScreen />;
}
