import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { DashboardScreen } from '@/admin/screens/DashboardScreen';

export const metadata: Metadata = { title: 'Dashboard' };

export default async function DashboardPage() {
  await requirePage('/dashboard');
  return <DashboardScreen />;
}
