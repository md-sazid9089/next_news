import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { SettingsScreen } from '@/admin/screens/SettingsScreen';

export const metadata: Metadata = { title: 'SEO & Settings' };

export default async function Page() {
  await requirePage('/settings');
  return <SettingsScreen />;
}
