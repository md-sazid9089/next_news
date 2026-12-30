import type { AdminArticle, ArticleStatus, Lang } from '../types';
import { isImageMime, sniffImage } from '@/lib/imageSignature';
import { primaryVersion, stripHtml } from '../utils';
import { AdminServiceError, MAX_UPLOAD_BYTES, type AdminContentService } from './contract';

export { AdminServiceError } from './contract';
export type { AdminContentService, DashboardData } from './contract';

let apiBase = '';

/** Called by the admin shell with the private base path, which is only known at request time. */
export function setAdminApiBase(basePath: string) {
  apiBase = basePath;
}

/** QA hooks: `?simulate=error|empty|slow` exercises error, empty and loading states. */
function simulation(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('simulate');
}

async function send<T>(body: BodyInit, headers?: HeadersInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBase}/api/content`, { method: 'POST', body, headers, credentials: 'same-origin', cache: 'no-store' });
  } catch {
    throw new AdminServiceError('The newsroom service did not respond. Check your connection and try again.', 'network');
  }
  const payload = (await response.json().catch(() => null)) as { result?: T; error?: string; code?: AdminServiceError['code'] } | null;
  if (!response.ok || !payload) {
    throw new AdminServiceError(payload?.error ?? 'The newsroom service did not respond. Check your connection and try again.', payload?.code ?? 'network');
  }
  return payload.result as T;
}

/** Cloudinary images: staff see drafts through the private console path, which checks their session. */
export function staffImageSrc(src: string): string {
  return src.startsWith('/img/') ? `${apiBase}/api${src}` : src;
}

/** Body HTML as staff see it in the editor and preview (draft images through the private path), and back. */
export function staffBodyHtml(html: string): string {
  return html.replace(/src="\/img\//g, `src="${apiBase}/api/img/`);
}
export function storedBodyHtml(html: string): string {
  return html.split(`src="${apiBase}/api/img/`).join('src="/img/');
}

const READS = /^(get|list)/;

async function call<T>(method: string, args: unknown[]): Promise<T> {
  const mode = simulation();
  if (mode === 'slow') await new Promise((r) => setTimeout(r, 2500));
  if (mode === 'error') throw new AdminServiceError('The newsroom service did not respond. Check your connection and try again.', 'network');
  const result = await send<T>(JSON.stringify({ method, args }), { 'Content-Type': 'application/json' });
  if (mode === 'empty' && READS.test(method)) {
    if (Array.isArray(result)) return [] as T;
    if (result && typeof result === 'object' && 'items' in result) return { ...result, items: [], total: 0, pages: 1 } as T;
  }
  return result;
}

interface UploadTicket { uploadUrl: string; fields: Record<string, string>; assetId: string; maxBytes: number }

/** Sends the file straight to Cloudinary with the server's signed fields. Progress goes to `onProgress` (0–1). */
function directUpload(ticket: UploadTicket, file: File, onProgress?: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(ticket.fields)) form.set(k, v);
    form.set('file', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', ticket.uploadUrl);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new AdminServiceError('The media service refused that file. Use a JPEG, PNG, GIF, WebP or AVIF image.', 'validation')));
    xhr.onerror = () => reject(new AdminServiceError('The upload was interrupted. Check your connection and try again.', 'network'));
    xhr.send(form);
  });
}

let progressListener: ((fraction: number) => void) | undefined;
/** The Media Library shows upload progress through this. */
export function onUploadProgress(listener: ((fraction: number) => void) | undefined) {
  progressListener = listener;
}

/** Cloudinary free-tier figures for the Media Library; null when Cloudinary is not configured or not reachable. */
export interface MediaUsage {
  plan?: string;
  creditsUsed: number | null;
  creditsLimit: number | null;
  usedPercent: number | null;
  storageBytes: number | null;
  bandwidthBytes: number | null;
  transformations: number | null;
  resources: number | null;
  updatedAt?: string;
}
export const mediaUsage = () => call<MediaUsage | null>('mediaUsage', []);


const overrides: Pick<AdminContentService, 'uploadMedia'> = {
  uploadMedia: async (file) => {
    // Cloudinary when the server has it configured: signed direct upload, then the server verifies what arrived.
    if (isImageMime(file.type)) {
      if (sniffImage(new Uint8Array(await file.slice(0, 16).arrayBuffer())) !== file.type) {
        throw new AdminServiceError('This file is not a valid image of the type its name suggests. Export it again as JPEG, PNG, GIF, WebP or AVIF.', 'validation');
      }
      const ticket = await call<UploadTicket | null>('mediaUploadTicket', [file.type, file.size]);
      if (ticket) {
        if (file.size > ticket.maxBytes) throw new AdminServiceError(`Images must be ${Math.round(ticket.maxBytes / 1048576)} MB or smaller.`, 'validation');
        await directUpload(ticket, file, progressListener);
        return call('mediaUploadConfirm', [ticket.assetId, file.name]);
      }
    }
    if (file.size > MAX_UPLOAD_BYTES) throw new AdminServiceError('Files must be smaller than 4 MB.', 'validation');
    const form = new FormData();
    form.set('file', file);
    return send(form);
  },
};

export const adminService = new Proxy(overrides as AdminContentService, {
  get: (target, name: string) => (name in target ? target[name as keyof AdminContentService] : (...args: unknown[]) => call(name, args)),
});

export function blankArticle(lang: Lang): AdminArticle {
  const now = new Date().toISOString();
  return {
    id: `n${Date.now().toString(36)}`,
    type: 'news',
    category: 'news',
    subcategory: undefined,
    tags: [],
    authorId: 'desk-report',
    image: null,
    versions: { [lang]: blankVersion() },
    createdAt: now,
    updatedAt: now,
    origin: 'newsroom',
  };
}

export function blankVersion() {
  return {
    headline: '', excerpt: '', body: '', status: 'draft' as ArticleStatus, updatedAt: new Date().toISOString(),
    seo: { metaTitle: '', metaDescription: '', slug: '', canonicalUrl: '', ogTitle: '', ogDescription: '', noIndex: false },
  };
}

export { primaryVersion, stripHtml };

export type EnquiryStatus = 'unread' | 'read' | 'archived';
export interface Enquiry {
  id: string; name: string; email: string; subject: string; category: string; message: string;
  created_at: string; status: EnquiryStatus; delivery: string;
}
export function inbox(status: EnquiryStatus, offset: number, id?: string) {
  return send<Enquiry[]>(JSON.stringify({ method: 'inbox', args: [status, offset, id] }), { 'Content-Type': 'application/json' });
}

/** Requests of the archive, e-paper and advertising screens. */
export const desk = <T>(method: string, ...args: unknown[]) => call<T>(method, args);
