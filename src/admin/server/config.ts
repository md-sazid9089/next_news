import { notFound } from 'next/navigation';
import { resolveAdminBasePath } from '../paths';

export function adminBasePath(): string | null {
  return resolveAdminBasePath(process.env.TNN_ADMIN_PATH, process.env.NODE_ENV);
}

/** Admin routes 404 when no valid private entry path is configured. */
export function requireAdminBasePath(): string {
  const base = adminBasePath();
  if (!base) notFound();
  return base;
}

export const isProduction = process.env.NODE_ENV === 'production';

export function devMockAuthEnabled(): boolean {
  return process.env.NODE_ENV === 'development' && process.env.TNN_ADMIN_DEV_MOCK_AUTH === 'true';
}
