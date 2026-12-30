import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { ArchiveScreen } from '@/admin/screens/ArchiveScreen';

export const metadata: Metadata = { title: 'Archive' };

export default async function Page() {
  await requirePage('/archive');
  return <ArchiveScreen />;
}
