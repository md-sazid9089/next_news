import { imageRedirect } from '@/lib/imageRedirect';
import { getContent } from '@/lib/content';
import { editionUsesImage } from '@/epaper/public';
import { getCampaigns, liveCampaigns } from '@/lib/ads';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Readers only get images that a published article or a live campaign uses. Drafts stay private. */
async function published(id: string): Promise<boolean> {
  const needle = `/img/${id}/`;
  if (liveCampaigns(await getCampaigns(), Date.now()).some((c) => c.creativeSrc.startsWith(needle) || c.creativeSrcMobile?.startsWith(needle))) return true;
  for (const locale of ['en', 'bn'] as const) {
    const { articles } = await getContent(locale);
    if (articles.some((a) => a.image?.src?.startsWith(needle) || (a.bodyHtml ?? '').includes(needle))) return true;
  }
  // Published e-papers keep their pictures, also after a story itself was withdrawn.
  return editionUsesImage(needle, true);
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; variant: string }> }) {
  const { id, variant } = await params;
  return imageRedirect(id, variant, () => published(id), 'public');
}
