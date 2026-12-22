import type { CloudAsset } from '@/lib/imageRedirect';
import { hasDatabase } from './client';
import { sharedRows } from './store';

export async function readMedia(id: string): Promise<CloudAsset | null> {
  if (!hasDatabase()) return null;
  return ((await sharedRows('media')).find((r) => r.key === `media:${id}`)?.data as CloudAsset | undefined) ?? null;
}
