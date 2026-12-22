import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * The 1200×630 picture of a story that social networks fetch for link previews. Their crawlers ask for the same picture
 * again and again, ignore robots.txt and do not keep browser-style caches, so a redirect to Cloudinary charges its
 * bandwidth for every visit. This server fetches each picture once, keeps it on disk and answers the crawlers itself.
 *
 * The signed address names the asset version and the crop, so a changed picture has a new key. Whether a picture may be
 * shown at all is decided by the caller on every request, never here. The folder is replaced with each deployment.
 */
const DIR = path.join(/* turbopackIgnore: true */ process.cwd(), '.next', 'cache', 'social-previews');
const MAX_BYTES = 2 * 1024 * 1024;
/** After a failure, how long callers fall back without asking again. */
const RETRY_MS = 60_000;

const running = new Map<string, Promise<Buffer | null>>();
const failedAt = new Map<string, number>();

export const previewKey = (signedUrl: string) => createHash('sha256').update(signedUrl).digest('hex').slice(0, 40);

/** The picture's bytes, or null when it cannot be fetched now. */
export async function socialPreview(signedUrl: string, dir = DIR, get: typeof fetch = fetch): Promise<Buffer | null> {
  const key = previewKey(signedUrl);
  const file = path.join(dir, `${key}.jpg`);
  const stored = await readFile(file).catch(() => null);
  if (stored?.length) return stored;
  if (Date.now() - (failedAt.get(key) ?? 0) < RETRY_MS) return null;
  const known = running.get(key);
  if (known) return known;
  const work = download(signedUrl, dir, file, get)
    .catch(() => null)
    .then((bytes) => {
      if (bytes) failedAt.delete(key);
      else {
        if (failedAt.size > 500) failedAt.clear();
        failedAt.set(key, Date.now());
      }
      return bytes;
    })
    .finally(() => running.delete(key));
  running.set(key, work);
  return work;
}

async function download(url: string, dir: string, file: string, get: typeof fetch): Promise<Buffer | null> {
  const response = await get(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/jpeg')) return null;
  if (Number(response.headers.get('content-length') ?? 0) > MAX_BYTES) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_BYTES) return null;
  // Written beside its final place and then renamed, so another process never reads half a picture. A server that
  // cannot write still answers; it only fetches again next time.
  const part = `${file}.${randomUUID()}`;
  await mkdir(dir, { recursive: true }).then(() => writeFile(part, bytes)).then(() => rename(part, file)).catch(() => undefined);
  return bytes;
}
