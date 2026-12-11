import { getCms, hasDatabase } from '@/cms/client';

export const runtime = 'nodejs';

const NAME = /^(up-[a-f0-9-]{36})\.(jpg|png|gif|webp|mp4|webm)$/;
const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

/**
 * An upload never changes under its URL, so its id is the validator. Browsers keep the bytes but check back on every use
 * (a cheap 304 while the file exists) and shared caches keep nothing, so a deleted upload is a 404 on the next request,
 * including for readers who loaded it before.
 */
const CACHING = { 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' };

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const id = NAME.exec((await params).file)?.[1];
  if (!id || !hasDatabase()) return notFound();
  const cms = await getCms();
  const where = { key: { equals: id } };
  const etag = `"${id}"`;
  const validators = (request.headers.get('if-none-match') ?? '').split(',').map((v) => v.trim().replace(/^W\//, ''));
  if (validators.includes(etag)) {
    const { totalDocs } = await cms.count({ collection: 'media-files', where });
    return totalDocs ? new Response(null, { status: 304, headers: { ...CACHING, ETag: etag } }) : notFound();
  }
  const result = await cms.find({ collection: 'media-files', where, depth: 0, limit: 1 });
  const found = result.docs[0] as unknown as { mime: string; content: string } | undefined;
  if (!found) return notFound();
  return new Response(new Uint8Array(Buffer.from(found.content, 'base64')), {
    headers: { ...CACHING, 'Content-Type': found.mime, ETag: etag },
  });
}
