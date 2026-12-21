import { requirePage } from '@/staff/guard';
import { WebsitePagesScreen } from '@/admin/screens/WebsitePagesScreen';

export const metadata = { title: 'Website Pages' };
export default async function Page() {
  await requirePage('/website-pages');
  return <WebsitePagesScreen />;
}
