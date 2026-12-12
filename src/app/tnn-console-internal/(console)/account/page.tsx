import type { Metadata } from 'next';
import { AccountScreen } from '@/admin/screens/staff/AccountScreen';
import { requirePage } from '@/staff/guard';

export const metadata: Metadata = { title: 'My Account' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  await requirePage('/account');
  return <AccountScreen />;
}
