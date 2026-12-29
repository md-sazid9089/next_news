'use client';

import { adminService } from '../data/service';
import { AUTHOR_NAME, authorName } from '../screens/lookups';
import { useAsync } from './useAsync';

/** Author names for a list of stories. Asks the server only when a story credits an author added in the newsroom. */
export function useAuthorName(ids: readonly string[]): (id: string) => string {
  const added = [...new Set(ids.filter((id) => !Object.hasOwn(AUTHOR_NAME, id)))].sort().join(' ');
  // Names are a convenience here: if they cannot load, the id is shown instead.
  const list = useAsync(() => (added ? adminService.listAuthors().catch(() => []) : Promise.resolve([])), [added]);
  return (id) => list.data?.find((a) => a.id === id)?.name ?? authorName(id);
}
