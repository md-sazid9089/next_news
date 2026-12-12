import type { Metadata } from 'next';
import { requirePage } from '@/staff/guard';
import { TaxonomyScreen } from '@/admin/screens/TaxonomyScreen';

export const metadata: Metadata = { title: 'Categories & Tags' };

export default async function Page() {
  await requirePage('/taxonomy');
  return <TaxonomyScreen />;
}
