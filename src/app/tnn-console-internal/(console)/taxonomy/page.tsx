import type { Metadata } from 'next';
import { TaxonomyScreen } from '@/admin/screens/TaxonomyScreen';

export const metadata: Metadata = { title: 'Categories & Tags' };

export default function Page() {
  return <TaxonomyScreen />;
}
