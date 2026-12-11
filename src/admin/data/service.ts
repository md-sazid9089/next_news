import type { AdminArticle, ArticleStatus, Lang } from '../types';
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

const overrides: Pick<AdminContentService, 'uploadMedia'> = {
  uploadMedia: async (file) => {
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
