import type { Metadata } from 'next';
import { AccountTokenScreen } from '@/admin/screens/staff/AccountTokenScreen';

export const metadata: Metadata = { title: 'Accept invitation' };

export default function InvitePage() {
  return <AccountTokenScreen kind="invite" />;
}
