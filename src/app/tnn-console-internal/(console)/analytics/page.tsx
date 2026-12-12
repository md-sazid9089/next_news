import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { AnalyticsScreen } from '@/admin/screens/AnalyticsScreen';

export const metadata: Metadata = { title: 'Analytics' };

export default async function Page() {
  await requirePage('/analytics');
  return <AnalyticsScreen />;
}
