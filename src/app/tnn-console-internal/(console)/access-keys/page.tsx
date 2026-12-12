import type { Metadata } from 'next';
import { AccessKeysScreen } from '@/admin/screens/staff/AccessKeysScreen';
import { requirePage } from '@/staff/guard';

export const metadata: Metadata = { title: 'Access Keys' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  await requirePage('/access-keys');
  return <AccessKeysScreen />;
}
