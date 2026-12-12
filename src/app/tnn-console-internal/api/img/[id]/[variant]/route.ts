import type { NextRequest } from 'next/server';
import { adminBasePath } from '@/admin/server/config';
import { imageRedirect } from '@/lib/imageRedirect';
import { allowed, requestPrincipal } from '@/staff/principal';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Staff previews of any asset, including unpublished drafts. Needs a live newsroom session. `?view=full` shows the
 * whole stored image, for choosing a crop. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; variant: string }> }) {
  const { id, variant } = await params;
  if (!adminBasePath()) return new Response('Not found', { status: 404 });
  const principal = await requestPrincipal(request, false).catch(() => null);
  return imageRedirect(id, variant, async () => Boolean(principal && allowed(principal, 'content.read')), 'staff', [request.nextUrl.searchParams.get('view'), new URL(request.url).searchParams.get('view')].includes('full'));
}
