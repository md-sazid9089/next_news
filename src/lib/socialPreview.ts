import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * The 1200×630 picture of a story that social networks fetch for link previews. Their crawlers ask for the same picture
 * again and again, ignore robots.txt and do not keep browser-style caches, so a redirect to Cloudinary charges its
 * bandwidth for every visit. This server fetches each picture once, keeps it on disk and answers the crawlers itself.
 *
 * Files are named `<asset id>-<hash of the signed address>.jpg`. The address names the asset version and the crop, so a
 * changed picture is fetched anew and replaces the old file. Whether a picture may be shown at all is decided by the
 * caller on every request, never here. The folder is bounded, and a deployment starts with an empty one.
 */
const DIR = path.join(/* turbopackIgnore: true */ process.cwd(), '.next', 'cache', 'social-previews');
const MAX_BYTES = 2 * 1024 * 1024;
export const LIMITS = { files: 300, bytes: 50 * 1024 * 1024 };
/** After a failure, how long callers fall back without asking again. */
const RETRY_MS = 60_000;
/** A half-written file this old belongs to a process that stopped. */
const ABANDONED_MS = 10 * 60_000;

const running = new Map<string, Promise<Buffer | null>>();
const failedAt = new Map<string, number>();

export const previewKey = (signedUrl: string) => createHash('sha256').update(signedUrl).digest('hex').slice(0, 40);

/** The picture's bytes, or null when it cannot be fetched now. */
export async function socialPreview(assetId: string, signedUrl: string, dir = DIR, get: typeof fetch = fetch): Promise<Buffer | null> {
  const name = `${assetId}-${previewKey(signedUrl)}.jpg`;
  const stored = await readFile(path.join(dir, name)).catch(() => null);
  if (stored?.length) return stored;
  if (Date.now() - (failedAt.get(name) ?? 0) < RETRY_MS) return null;
  const known = running.get(name);
  if (known) return known;
  const work = download(signedUrl, get)
    .catch(() => null)
    .then(async (bytes) => {
      if (bytes) {
        failedAt.delete(name);
        // A server that cannot write still answers; it only fetches again next time.
        await keep(dir, assetId, name, bytes).catch(() => undefined);
      } else {
        if (failedAt.size > 500) failedAt.clear();
        failedAt.set(name, Date.now());
      }
      return bytes;
    })
    .finally(() => running.delete(name));
  running.set(name, work);
  return work;
}

async function download(url: string, get: typeof fetch): Promise<Buffer | null> {
  const response = await get(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/jpeg')) return null;
  if (Number(response.headers.get('content-length') ?? 0) > MAX_BYTES) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  return bytes.length && bytes.length <= MAX_BYTES ? bytes : null;
}

async function keep(dir: string, assetId: string, name: string, bytes: Buffer): Promise<void> {
  await mkdir(dir, { recursive: true });
  // Written beside its final place and then renamed, so another process never reads half a picture.
  const part = path.join(dir, `${name}.${randomUUID()}.part`);
  await writeFile(part, bytes);
  await rename(part, path.join(dir, name));
  await forgetPreviews(assetId, dir, name);
  await prune(dir);
}

/** Removes an asset's stored pictures (all but `except`): older crops, or everything once the asset is deleted. */
export async function forgetPreviews(assetId: string, dir = DIR, except?: string): Promise<void> {
  const names = await readdir(dir).catch(() => [] as string[]);
  await Promise.all(names.filter((n) => n.startsWith(`${assetId}-`) && n.endsWith('.jpg') && n !== except).map((n) => rm(path.join(dir, n), { force: true })));
}

/** Keeps the folder within its limits; the pictures stored longest ago go first. */
export async function prune(dir = DIR, limits = LIMITS): Promise<void> {
  const files = (await Promise.all((await readdir(dir)).map(async (name) => {
    const info = await stat(path.join(dir, name)).catch(() => null);
    return info && { name, size: info.size, at: info.mtimeMs };
  }))).filter((f) => f !== null);
  const drop = files.filter((f) => f.name.endsWith('.part') && Date.now() - f.at > ABANDONED_MS);
  const pictures = files.filter((f) => f.name.endsWith('.jpg')).sort((a, b) => b.at - a.at);
  let bytes = 0;
  pictures.forEach((f, i) => {
    bytes += f.size;
    if (i >= limits.files || bytes > limits.bytes) drop.push(f);
  });
  await Promise.all(drop.map((f) => rm(path.join(dir, f.name), { force: true })));
}
