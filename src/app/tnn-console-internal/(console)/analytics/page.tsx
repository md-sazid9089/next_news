import type { Metadata } from 'next';
import { AnalyticsScreen } from '@/admin/screens/AnalyticsScreen';

export const metadata: Metadata = { title: 'Analytics' };

export default function Page() {
  return <AnalyticsScreen />;
}
