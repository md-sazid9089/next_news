import { deployStage } from '@/config/deployment';

/**
 * Search-engine indexing switch. Off unless the owner sets `TNN_ALLOW_INDEXING=true` on a deployment declared as
 * production (`TNN_DEPLOY_ENV=production`, or Vercel Production). Previews, local builds and a site whose public URL is
 * a provider's temporary address are never indexable. Changing it requires a redeploy.
 */
const temporaryAddress = /\.(hostingersite\.com|vercel\.app)\/*$/i.test(process.env.NEXT_PUBLIC_SITE_URL ?? '');

export const indexingEnabled = deployStage() === 'production' && !temporaryAddress && process.env.TNN_ALLOW_INDEXING === 'true';
