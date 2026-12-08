import type { Metadata } from 'next';
import { HomepageScreen } from '@/admin/screens/HomepageScreen';

export const metadata: Metadata = { title: 'Homepage Manager' };

export default function HomepagePage() {
  return <HomepageScreen />;
}
