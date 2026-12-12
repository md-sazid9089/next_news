import type { CloudAsset } from '@/lib/imageRedirect';
import { getCms, hasDatabase } from './client';

export async function readMedia(id: string): Promise<CloudAsset | null> {
  if (!hasDatabase()) return null;
  const cms = await getCms();
  const result = await cms.find({ collection: 'records', where: { key: { equals: `media:${id}` } }, depth: 0, limit: 1 });
  return ((result.docs[0] as unknown as { data?: CloudAsset } | undefined)?.data) ?? null;
}
