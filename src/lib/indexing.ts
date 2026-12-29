import { indexingAllowed } from '@/config/deployment';

/** Search-engine indexing of this deployment; the rule is in `indexingAllowed`. Changing it requires a redeploy. */
export const indexingEnabled = indexingAllowed();
