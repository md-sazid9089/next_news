/**
 * Live check of the Cloudinary pipeline against the configured account, without the app:
 * signed ticket → direct upload → server-side verification → delivery variants → delete with CDN invalidation.
 * Usage: node scripts/cloudinary-smoke.ts <env-file> <image>...   (never prints credentials)
 */
import fs from 'node:fs';
import { cloudinaryConfig, destroy, signedUrl, uploadTicket, verifyUpload, type Variant } from '../src/lib/cloudinary.ts';

const [envFile, ...images] = process.argv.slice(2);
const env: Record<string, string> = {};
for (const line of fs.readFileSync(envFile!, 'utf8').split(/\r?\n/)) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line);
  if (m) env[m[1]!] = m[2]!.replace(/^"|"$/g, '');
}
const cfg = cloudinaryConfig(env);
if (!cfg) throw new Error('Cloudinary is not configured in that file');
console.log('folder', cfg.folder);

for (const path of images) {
  const bytes = fs.readFileSync(path);
  const t = uploadTicket(cfg);
  const form = new FormData();
  for (const [k, v] of Object.entries(t.fields)) form.set(k, v);
  form.set('file', new Blob([bytes], { type: 'image/jpeg' }), path.split('/').pop());
  const started = Date.now();
  const up = await fetch(t.uploadUrl, { method: 'POST', body: form });
  console.log(`\n${path}: original ${bytes.length} B; upload HTTP ${up.status} in ${Date.now() - started} ms`);
  if (!up.ok) { console.log(await up.text()); continue; }
  const v = await verifyUpload(cfg, t.assetId);
  if ('error' in v) { console.log('verify error', v.error); continue; }
  console.log(`stored master ${v.width}x${v.height} ${v.format} ${v.bytes} B`);
  // Tampering check: a changed field must be rejected by Cloudinary.
  const bad = new FormData();
  for (const [k, val] of Object.entries({ ...t.fields, public_id: `${cfg.folder}/evil-overwrite` })) bad.set(k, val);
  bad.set('file', new Blob([bytes], { type: 'image/jpeg' }), 'x.jpg');
  console.log('tampered ticket HTTP', (await fetch(t.uploadUrl, { method: 'POST', body: bad })).status);
  const unsigned = `https://res.cloudinary.com/${cfg.cloudName}/image/authenticated/v${v.version}/${v.publicId}`;
  console.log('unsigned direct URL HTTP', (await fetch(unsigned)).status);
  for (const variant of ['w480', 'w768', 'w1200', 'og'] as Variant[]) {
    for (const accept of ['image/avif,image/webp,*/*', 'image/webp,*/*']) {
      const s = Date.now();
      const r = await fetch(signedUrl(cfg, v.publicId, v.version, variant), { headers: { Accept: accept } });
      const body = Buffer.from(await r.arrayBuffer());
      console.log(`${variant.padEnd(5)} accept=${(accept.split(',')[0] ?? '').padEnd(10)} HTTP ${r.status} ${r.headers.get('content-type')} ${body.length} B ${Date.now() - s} ms cache=${r.headers.get('cache-control')}`);
      if (variant === 'og') break;
    }
  }
  console.log('delete:', await destroy(cfg, v.publicId), '| again:', await destroy(cfg, v.publicId));
  const after = await fetch(signedUrl(cfg, v.publicId, v.version, 'w480'));
  console.log('signed URL after delete HTTP', after.status);
}
