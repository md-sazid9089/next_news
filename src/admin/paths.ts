/**
 * Private admin entry. The panel is implemented under an internal route segment
 * that is never served directly; the proxy rewrites the configured, non-obvious
 * public entry path (TNN_ADMIN_PATH, server-only) to it.
 */
export const ADMIN_INTERNAL_SEGMENT = 'tnn-console-internal';
export const ADMIN_INTERNAL_PREFIX = `/${ADMIN_INTERNAL_SEGMENT}`;

/** Development-only fallback so `next dev` works without configuration. Production fails closed. */
export const DEV_ADMIN_PATH = '/newsroom-desk-dev';

const RESERVED_FIRST_SEGMENTS = new Set([
  'admin', 'administrator', 'wp-admin', 'login', 'signin', 'dashboard', 'cms', 'console', 'panel',
  'bn', 'en', 'api', 'search', 'photo', 'author', 'todays-news', 'top-news-center', ADMIN_INTERNAL_SEGMENT,
]);

const PATH_PATTERN = /^\/[a-z0-9][a-z0-9-]{5,62}(?:\/[a-z0-9][a-z0-9-]{1,62})?$/;

/**
 * Returns the normalized public admin base path, or null when the admin is
 * disabled (missing or unsafe configuration in production).
 */
export function resolveAdminBasePath(raw: string | undefined, nodeEnv: string | undefined): string | null {
  const value = raw?.trim().replace(/\/+$/, '');
  if (!value) return nodeEnv === 'production' ? null : DEV_ADMIN_PATH;
  if (!PATH_PATTERN.test(value)) return null;
  const first = value.split('/')[1] ?? '';
  if (RESERVED_FIRST_SEGMENTS.has(first) || first.includes('admin')) return null;
  return value;
}

export function isWithin(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}
