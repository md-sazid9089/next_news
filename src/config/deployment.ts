/**
 * Which environment this build and server belong to, independent of the hosting provider. `TNN_DEPLOY_ENV` is set by
 * hand on hosts such as Hostinger; Vercel's own `VERCEL_ENV` is the fallback, so existing Vercel deployments keep
 * working unchanged. Server-only. Plain TypeScript with no local imports, so unit tests and scripts can load it.
 */
type Env = Record<string, string | undefined>;

export const DEPLOY_STAGES = ['production', 'preview', 'development'] as const;
export type DeployStage = (typeof DEPLOY_STAGES)[number];

/** The declared stage, or null when the host declares none (or an unknown value). */
export function deployStage(env: Env = process.env): DeployStage | null {
  const raw = (env.TNN_DEPLOY_ENV || env.VERCEL_ENV || '').trim();
  return (DEPLOY_STAGES as readonly string[]).includes(raw) ? (raw as DeployStage) : null;
}

/** An undeclared NODE_ENV=production server counts as production, so forgetting the variable never relaxes a rule. */
export function isProductionStage(env: Env = process.env): boolean {
  const stage = deployStage(env);
  return stage ? stage === 'production' : env.NODE_ENV === 'production';
}

/** True only for a deployment declared as production whose public address is not a provider's temporary one. */
export function isPublicSite(env: Env = process.env): boolean {
  const url = (env.NEXT_PUBLIC_SITE_URL ?? '').trim();
  return deployStage(env) === 'production' && !/\.(hostingersite\.com|vercel\.app)(:\d+)?(\/|$)/i.test(url);
}

/**
 * Whether search engines may index the site. On for the public site unless `TNN_ALLOW_INDEXING=false`, so moving hosts
 * without copying an optional variable cannot hide the site again. Always off everywhere else.
 */
export function indexingAllowed(env: Env = process.env): boolean {
  return isPublicSite(env) && (env.TNN_ALLOW_INDEXING ?? '').trim().toLowerCase() !== 'false';
}

/** Fetchers that build the preview card of a shared link. They obey robots.txt but do not feed a search index. */
const LINK_PREVIEW_CRAWLERS = ['facebookexternalhit', 'Facebot', 'WhatsApp', 'Twitterbot', 'LinkedInBot', 'TelegramBot'];
const PRIVATE_PATHS = ['/api/', '/staff-account', '/search', '/bn/search'];

/**
 * robots.txt rules. Facebook reports a page blocked here as "403 Forbidden", whatever the server answers, so link
 * previews stay allowed on the public site even while search indexing is off. Staging and previews block everyone.
 */
export function robotsRules(env: Env = process.env) {
  const everyone = indexingAllowed(env) ? { userAgent: '*', allow: '/', disallow: PRIVATE_PATHS } : { userAgent: '*', disallow: '/' };
  return isPublicSite(env) ? [everyone, { userAgent: LINK_PREVIEW_CRAWLERS, allow: '/', disallow: PRIVATE_PATHS }] : [everyone];
}

/**
 * The visitor's address as reported by the platform in front of the app, or null when nothing trustworthy is known.
 *  - Vercel overwrites its own headers.
 *  - Hostinger's CDN sets X-Real-IP and appends the connecting address as the LAST X-Forwarded-For entry; earlier
 *    entries come from the visitor and can be forged.
 */
export function platformClientIp(headers: { get(name: string): string | null }, env: Env = process.env): string | null {
  if (env.VERCEL) return (headers.get('x-vercel-forwarded-for') ?? headers.get('x-real-ip'))?.split(',')[0]?.trim() || null;
  return headers.get('x-real-ip')?.trim() || headers.get('x-forwarded-for')?.split(',').pop()?.trim() || null;
}
