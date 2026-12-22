import { imageRedirect } from '@/lib/imageRedirect';
import { getContent } from '@/lib/content';
import { getCampaigns, liveCampaigns } from '@/lib/ads';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Readers only get images that a published article or a live campaign uses. Drafts stay private. */
async function published(id: string): Promise<boolean> {
  const needle = `/img/${id}/`;
  if (liveCampaigns(await getCampaigns(), Date.now()).some((c) => c.creativeSrc.startsWith(needle))) return true;
  for (const locale of ['en', 'bn'] as const) {
    const { articles } = await getContent(locale);
    if (articles.some((a) => a.image?.src?.startsWith(needle) || (a.bodyHtml ?? '').includes(needle))) return true;
  }
  return false;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string; variant: string }> }) {
  const { id, variant } = await params;
  return imageRedirect(id, variant, () => published(id), 'public', false, request.headers.get('if-none-match'));
}
