import { imageRedirect } from '@/lib/imageRedirect';
import { getContent } from '@/lib/content';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Readers only get images that a published article uses (featured image or body). Drafts stay private. */
async function published(id: string): Promise<boolean> {
  const needle = `/img/${id}/`;
  for (const locale of ['en', 'bn'] as const) {
    const { articles } = await getContent(locale);
    if (articles.some((a) => a.image?.src?.startsWith(needle) || JSON.stringify(a.body ?? '').includes(needle))) return true;
  }
  return false;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; variant: string }> }) {
  const { id, variant } = await params;
  return imageRedirect(id, variant, () => published(id), 'public');
}
