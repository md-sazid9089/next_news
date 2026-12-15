/**
 * Search-engine indexing switch. Off unless the owner sets `TNN_ALLOW_INDEXING=true` on the Vercel Production
 * environment; previews and local builds are never indexable. Changing it requires a redeploy.
 */
export const indexingEnabled = process.env.VERCEL_ENV === 'production' && process.env.TNN_ALLOW_INDEXING === 'true';
