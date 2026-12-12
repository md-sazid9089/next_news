/**
 * Moves images that were uploaded into Postgres (`media-files`, served from /media/up-….ext) to Cloudinary.
 *
 *   pnpm media:migrate                 Dry run: lists what would move. Changes nothing.
 *   pnpm media:migrate apply=yes       Uploads each image, records it, and points every article (featured image and
 *                                      body) at the new /img/<id>/w1200 address.
 *   pnpm media:migrate apply=yes delete-old=yes
 *                                      Also removes the old Postgres copy once nothing points at it any more.
 *
 * Needs DATABASE_URL, PAYLOAD_SECRET and the CLOUDINARY_* variables of the environment being migrated. Safe to rerun:
 * an image that was already moved (its record says `migratedFrom`) is skipped. Videos stay where they are. Article text
 * changes do not create revisions or touch statuses; only the image address changes. Never prints credentials.
 */
import { getCms, withWriteLock } from '../src/cms/client';
import { loadDatabase, persist, snapshot } from '../src/cms/store';
import { cloudinaryConfig, uploadTicket, verifyUpload } from '../src/lib/cloudinary';
import type { MediaAsset } from '../src/admin/types';

const argv = process.argv.slice(2).map(String);
const flag = (name: string) => argv.includes(`${name}=yes`);
const apply = flag('apply');
const deleteOld = flag('delete-old');
const IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const cfg = cloudinaryConfig();
if (!cfg) {
  console.error('migrate-media: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET are required');
  process.exit(1);
}

const cms = await getCms();
const files = (await cms.find({ collection: 'media-files', depth: 0, limit: 0, pagination: false })).docs as unknown as { id: string | number; key: string; mime: string; content: string }[];
const db = await loadDatabase();
const before = snapshot(db);
const already = new Set(db.media.map((m) => (m as MediaAsset & { migratedFrom?: string }).migratedFrom).filter(Boolean));
const images = files.filter((f) => IMAGE_MIME.includes(f.mime) && !already.has(f.key));
console.log(`Postgres uploads: ${files.length} (${images.length} images to move, ${files.length - images.length} skipped: videos or already moved). Folder: ${cfg.folder}.`);

let moved = 0;
for (const file of images) {
  const old = db.media.find((m) => m.id === file.key);
  const oldPath = old?.src ?? '';
  const users = db.articles.filter((a) => a.image?.src === oldPath || a.image?.mediaId === file.key || Object.values(a.versions).some((v) => oldPath && v?.body.includes(oldPath)));
  console.log(`- ${file.key} (${file.mime}, ${Math.round((file.content.length * 3) / 4 / 1024)} KB) used by ${users.length} article(s)`);
  if (!apply) continue;

  const ticket = uploadTicket(cfg);
  const form = new FormData();
  for (const [k, v] of Object.entries(ticket.fields)) form.set(k, v);
  form.set('file', new Blob([Buffer.from(file.content, 'base64')], { type: file.mime }), old?.title || file.key);
  const up = await fetch(ticket.uploadUrl, { method: 'POST', body: form, signal: AbortSignal.timeout(60_000) });
  if (!up.ok) {
    console.error(`  upload refused (HTTP ${up.status}); left in place`);
    continue;
  }
  const verified = await verifyUpload(cfg, ticket.assetId);
  if ('error' in verified) {
    console.error(`  ${verified.error}; left in place`);
    continue;
  }
  const id = ticket.assetId;
  const src = `/img/${id}/w1200`;
  const asset: MediaAsset & { cloud: { publicId: string; version: number }; migratedFrom: string; provider: 'cloudinary' } = {
    ...(old ?? { kind: 'image', title: file.key, alt: '', caption: '', credit: '', usedIn: [], uploadedAt: new Date().toISOString() }),
    id,
    kind: 'image',
    src,
    thumb: `/img/${id}/w480`,
    width: verified.width,
    height: verified.height,
    sizeKb: Math.max(1, Math.round(verified.bytes / 1024)),
    format: verified.format.toUpperCase(),
    provider: 'cloudinary',
    cloud: { publicId: verified.publicId, version: verified.version },
    migratedFrom: file.key,
  };
  db.media.unshift(asset);
  for (const article of users) {
    if (article.image && (article.image.src === oldPath || article.image.mediaId === file.key)) article.image = { ...article.image, src, mediaId: id };
    for (const version of Object.values(article.versions)) if (version && oldPath) version.body = version.body.split(oldPath).join(src);
  }
  if (deleteOld && old) db.media.splice(db.media.indexOf(old), 1);
  await withWriteLock(async () => {
    await persist(before, db);
    if (deleteOld) await cms.delete({ collection: 'media-files', where: { key: { equals: file.key } }, depth: 0 });
  });
  // The next image compares against what is stored now.
  before.clear();
  for (const [k, v] of snapshot(db)) before.set(k, v);
  moved += 1;
  console.log(`  moved to ${id}${deleteOld ? '; old copy removed' : '; old copy kept'}`);
}

console.log(apply ? `Done: ${moved} of ${images.length} moved.` : 'Dry run only. Rerun with apply=yes to move them.');
process.exit(0);
