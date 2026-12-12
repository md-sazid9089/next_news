import type { Metadata } from 'next';
import { StaffScreen } from '@/admin/screens/staff/StaffScreen';
import { requirePage } from '@/staff/guard';

export const metadata: Metadata = { title: 'Staff' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  await requirePage('/staff');
  return <StaffScreen />;
}
