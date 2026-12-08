import type { Metadata } from 'next';
import { DashboardScreen } from '@/admin/screens/DashboardScreen';

export const metadata: Metadata = { title: 'Dashboard' };

export default function DashboardPage() {
  return <DashboardScreen />;
}
