import { tx } from '@/staff/db';
import { audit } from '@/staff/audit';
import { revalidatePath } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { AdminServiceError } from '@/admin/data/contract';
import { adminBasePath } from '@/admin/server/config';
import { sameOrigin } from '@/admin/server/request';
import { hasDatabase } from '@/cms/client';
import { isMethod, runNewsroom, uploadMedia, type NewsroomActor, type WriteEffects } from '@/cms/newsroom';
import { allowed, requestPrincipal, type Principal } from '@/staff/principal';
import { MAX_IMAGE_BYTES, cloudinaryConfig, maxImageMessage, uploadTicket, usage } from '@/lib/cloudinary';
import { isImageMime } from '@/lib/imageSignature';
import { confirmCloudUpload } from '@/cms/cloudMedia';
import { takeUploadSlot } from '@/cms/uploadLimits';
import { holdBackEditions, isDeskMethod, runDesk } from '@/cms/desk';
import { methodAllowed } from '@/staff/rbac';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** A 4 MB upload plus multipart framing. */
const MAX_REQUEST_BYTES = 4.5 * 1024 * 1024;
const NO_STORE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const STATUS: Record<AdminServiceError['code'], number> = { validation: 400, conflict: 409, 'not-found': 404, 'session-expired': 401, forbidden: 403, network: 502 };

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });
const fail = (error: string, code: AdminServiceError['code'], status = STATUS[code]) => reply({ error, code }, status);

/**
 * Expires every public page: the masthead, breaking banner and related lists put one story on many pages. Pages are
 * rendered again only when next visited. Called only for writes that readers can see (`WriteEffects`).
 */
function publish() {
  revalidatePath('/[locale]', 'layout');
  revalidatePath('/sitemap.xml');
  revalidatePath('/news-sitemap.xml');
}

export async function POST(request: NextRequest) {
  if (!adminBasePath()) return reply({ error: 'not-found' }, 404);
  if (!sameOrigin(request)) return reply({ error: 'forbidden' }, 403);
  let principal: Principal | null;
  try {
    principal = await requestPrincipal(request);
  } catch {
    // The session store is unreachable: refuse rather than guess.
    return fail('The newsroom service is temporarily unavailable.', 'network', 503);
  }
  if (!principal) return fail('Your session has expired. Sign in again.', 'session-expired');
  const actor: NewsroomActor = { role: principal.role, userId: principal.kind === 'staff' ? principal.session.userId : null };
  if (!hasDatabase()) return fail('No database is configured for the newsroom.', 'network', 503);
  // Reject anything larger than an upload can be before reading it.
  if (Number(request.headers.get('content-length') ?? 0) > MAX_REQUEST_BYTES) return fail('That request is too large.', 'validation', 413);

  try {
    if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
      const file = (await request.formData()).get('file');
      if (!allowed(principal, 'media.upload')) return fail('Your role does not allow that action.', 'forbidden');
      if (!(file instanceof File)) return fail('Choose a file to upload.', 'validation');
      return reply({ result: await uploadMedia(file) });
    }
    const body = (await request.json().catch(() => null)) as { method?: unknown; args?: unknown } | null;
    // Cloudinary direct uploads: a signed, single-asset ticket, then a server-side check of what actually arrived.
    if (body?.method === 'mediaUploadTicket' || body?.method === 'mediaUploadConfirm') {
      if (!allowed(principal, 'media.upload')) return fail('Your role does not allow that action.', 'forbidden');
      const cfg = cloudinaryConfig();
      if (!cfg) return reply({ result: null });
      if (body.method === 'mediaUploadTicket') {
        // The browser checked the file's leading bytes; the declared type and size are checked again here, and Cloudinary
        // (signed allowed_formats) decodes the file itself, so SVG, scripts and executables never become media.
        const [mime, size] = Array.isArray(body.args) ? body.args : [];
        if (!isImageMime(mime)) return fail('Upload a JPEG, PNG, GIF, WebP or AVIF image. SVG and other files are not accepted.', 'validation');
        if (typeof size !== 'number' || !(size > 0) || size > MAX_IMAGE_BYTES) return fail(maxImageMessage(), 'validation', 413);
        if (!(await takeUploadSlot(actor.userId ?? 'legacy'))) return fail('Too many uploads in a short time. Wait a few minutes.', 'validation', 429);
        return reply({ result: uploadTicket(cfg) });
      }
      const [assetId, title] = Array.isArray(body.args) ? body.args : [];
      const asset = await confirmCloudUpload(cfg, String(assetId ?? ''), String(title ?? ''), actor.userId);
      return reply({ result: asset });
    }
    // Free-tier usage from Cloudinary's Admin API, for the Media Library summary. Figures only; nothing secret.
    if (body?.method === 'mediaUsage') {
      if (!allowed(principal, 'media.manage')) return fail('Your role does not allow that action.', 'forbidden');
      const cfg = cloudinaryConfig();
      const raw = cfg ? await usage(cfg).catch(() => null) : null;
      if (!raw) return reply({ result: null });
      return reply({
        result: {
          plan: typeof raw.plan === 'string' ? raw.plan : undefined,
          creditsUsed: raw.credits?.usage ?? null,
          creditsLimit: raw.credits?.limit ?? null,
          usedPercent: raw.credits?.used_percent ?? null,
          storageBytes: raw.storage?.usage ?? null,
          bandwidthBytes: raw.bandwidth?.usage ?? null,
          transformations: raw.transformations?.usage ?? null,
          resources: raw.resources ?? null,
          updatedAt: typeof raw.last_updated === 'string' ? raw.last_updated : undefined,
        },
      });
    }
    if (body?.method === 'inbox') {
      if (!allowed(principal, 'settings.manage')) return fail('Access denied.', 'forbidden');
      const [status, offset, id] = Array.isArray(body.args) ? body.args : [];
      if (!['read', 'unread', 'archived'].includes(status) || !Number.isSafeInteger(offset) || offset < 0 ||
          (id != null && (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)))) return fail('Invalid request.', 'validation');
      const result = await tx(async client => {
        const rows = id
          ? await client.query('UPDATE staff_auth.enquiries SET status=$1 WHERE id=$2 RETURNING id', [status, id])
          : await client.query('SELECT * FROM staff_auth.enquiries WHERE status=$1 ORDER BY created_at DESC, id LIMIT 21 OFFSET $2', [status, offset]);
        await audit({ type: id ? 'enquiry.status' : 'enquiry.list', actorId: actor.userId, outcome: 'success', metadata: { status, resource: id ?? 'inbox' } }, client);
        return rows.rows;
      });
      return reply({ result });
    }
    if (isDeskMethod(body?.method) && Array.isArray(body.args)) {
      if (!methodAllowed(actor.role, body.method)) return fail('Your role does not allow that action.', 'forbidden');
      const { result, publicChange } = await runDesk(body.method, body.args.map((a) => (a === null ? undefined : a)), actor.userId);
      if (publicChange) revalidatePath('/[locale]/e-paper/[[...slug]]', 'page');
      return reply({ result: result ?? null });
    }
    if (!body || !isMethod(body.method) || !Array.isArray(body.args)) return fail('Unknown request.', 'validation');
    // JSON turns omitted trailing arguments into null; the service expects undefined.
    const args = body.args.map((a) => (a === null ? undefined : a));
    const effects: WriteEffects = { publicChange: false };
    const result = await runNewsroom(body.method, args, actor, effects);
    if (effects.publicChange) {
      publish();
      // The story is saved whatever happens here; a waiting edition that lost a story must not go out by itself.
      await holdBackEditions().catch((error) => console.error('Scheduled editions could not be checked', error));
    }
    return reply({ result: result ?? null });
  } catch (error) {
    if (error instanceof AdminServiceError) return fail(error.message, error.code);
    console.error('Newsroom request failed', error);
    return fail('The newsroom service could not complete that request.', 'network', 500);
  }
}
