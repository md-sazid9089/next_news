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
