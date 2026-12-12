import type { Metadata } from 'next';
import { AccountTokenScreen } from '@/admin/screens/staff/AccountTokenScreen';

export const metadata: Metadata = { title: 'Reset password' };

export default function ResetPage() {
  return <AccountTokenScreen kind="reset" />;
}
