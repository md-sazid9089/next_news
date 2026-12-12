/** Server-side page guards for the console. Pages are denied unless the caller's role grants the page's permission. */
import { redirect } from 'next/navigation';
import { requireAdminBasePath } from '@/admin/server/config';
import { allowed, currentPrincipal, type Principal } from './principal';
import { PAGE_PERMISSIONS } from './rbac';

/** Any signed-in principal; otherwise back to the private sign-in screen. A database outage throws (fails closed). */
export async function requireConsole(): Promise<{ principal: Principal; basePath: string }> {
  const basePath = requireAdminBasePath();
  const principal = await currentPrincipal();
  if (!principal) redirect(`${basePath}?reason=signin`);
  return { principal, basePath };
}

/** A console page: signed in and permitted. Unpermitted pages send the user to their dashboard. */
export async function requirePage(page: keyof typeof PAGE_PERMISSIONS): Promise<{ principal: Principal; basePath: string }> {
  const context = await requireConsole();
  const permission = PAGE_PERMISSIONS[page];
  if (!permission || !allowed(context.principal, permission)) redirect(`${context.basePath}/dashboard?denied=1`);
  return context;
}
