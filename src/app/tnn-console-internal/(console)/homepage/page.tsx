import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { HomepageScreen } from '@/admin/screens/HomepageScreen';

export const metadata: Metadata = { title: 'Homepage Manager' };

export default async function HomepagePage() {
  await requirePage('/homepage');
  return <HomepageScreen />;
}
