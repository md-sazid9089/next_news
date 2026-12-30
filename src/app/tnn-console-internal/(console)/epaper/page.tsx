import type { Metadata } from 'next';
import { libreCaslonCondensed } from '@/app/fonts';
import { requirePage } from '@/staff/guard';
import { EpaperScreen } from '@/admin/screens/EpaperScreen';

export const metadata: Metadata = { title: 'E-paper' };

export default async function Page() {
  await requirePage('/epaper');
  return <div className={libreCaslonCondensed.variable}><EpaperScreen /></div>;
}
