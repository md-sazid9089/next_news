import { getCms, hasDatabase } from '@/cms/client';

export const runtime = 'nodejs';

const NAME = /^(up-[a-f0-9-]{36})\.(jpg|png|gif|webp|mp4|webm)$/;

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const id = NAME.exec((await params).file)?.[1];
  if (!id || !hasDatabase()) return new Response('Not found', { status: 404 });
  const cms = await getCms();
  const result = await cms.find({ collection: 'media-files', where: { key: { equals: id } }, depth: 0, limit: 1 });
  const found = result.docs[0] as unknown as { mime: string; content: string } | undefined;
  if (!found) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(Buffer.from(found.content, 'base64')), {
    headers: {
      'Content-Type': found.mime,
      // Browsers may keep these unique URLs; shared caches (the CDN) must not, so a deleted upload stops being served.
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
