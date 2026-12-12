import type { AdminArticle, ArticleStatus, AttentionIssue, Campaign, CampaignStatus, Lang } from './types';

const dhaka = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});
const dhakaDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric' });

export function formatDateTime(iso: string | undefined): string {
  return iso ? dhaka.format(new Date(iso)) : '—';
}

export function formatDate(iso: string | undefined): string {
  return iso ? dhakaDate.format(new Date(iso)) : '—';
}

export function relativeTime(iso: string | undefined, now = Date.now()): string {
  if (!iso) return '—';
  const diff = new Date(iso).getTime() - now;
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60_000);
  const label = mins < 1 ? 'just now' : mins < 60 ? `${mins} min` : mins < 1440 ? `${Math.round(mins / 60)} h` : `${Math.round(mins / 1440)} d`;
  if (label === 'just now') return label;
  return diff < 0 ? `${label} ago` : `in ${label}`;
}

export const formatNumber = (n: number) => new Intl.NumberFormat('en-US').format(Math.round(n));
export const formatCompact = (n: number) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

/** Converts an ISO string to the value of a datetime-local input in Asia/Dhaka (UTC+6, no DST). */
export function toDhakaInput(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 6 * 3_600_000);
  return d.toISOString().slice(0, 16);
}

export function fromDhakaInput(value: string): string | undefined {
  if (!value) return undefined;
  const ms = Date.parse(`${value}:00+06:00`);
  return Number.isNaN(ms) ? undefined : new Date(ms).toISOString();
}

export function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}

export function wordCount(html: string): number {
  const text = stripHtml(html);
  return text ? text.split(' ').length : 0;
}

export function slugify(text: string): string {
  return text.toLowerCase().replace(/['’‘"“”]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

const ALLOWED_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'H2', 'H3', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'A']);

/** Allow-list sanitizer for editor output (browser only). The backend must sanitize again on save. */
export function sanitizeHtml(html: string): string {
  if (typeof window === 'undefined') return html;
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild as HTMLElement;
  const walk = (node: Element) => {
    for (const child of [...node.children]) {
      if (!ALLOWED_TAGS.has(child.tagName)) {
        child.replaceWith(...child.childNodes);
        continue;
      }
      for (const attr of [...child.attributes]) {
        const keep = child.tagName === 'A' && attr.name === 'href' && /^(https?:|\/|mailto:)/i.test(attr.value);
        if (!keep) child.removeAttribute(attr.name);
      }
      if (child.tagName === 'A') child.setAttribute('rel', 'noopener noreferrer');
      walk(child);
    }
  };
  walk(root);
  return root.innerHTML;
}

export function primaryVersion(article: AdminArticle) {
  return article.versions.en ?? article.versions.bn!;
}

export function headlineOf(article: AdminArticle, lang?: Lang): string {
  return (lang ? article.versions[lang]?.headline : undefined) ?? primaryVersion(article)?.headline ?? 'Untitled';
}

const STATUS_RANK: Record<ArticleStatus, number> = { published: 4, scheduled: 3, ready: 2, changes_requested: 1, draft: 0, archived: -1 };

/** The furthest-advanced status across languages, used for list badges. */
export function overallStatus(article: AdminArticle): ArticleStatus {
  const statuses = Object.values(article.versions).map((v) => v!.status);
  return statuses.reduce<ArticleStatus>((best, s) => (STATUS_RANK[s] > STATUS_RANK[best] ? s : best), statuses[0] ?? 'draft');
}

export function attentionIssues(article: AdminArticle, now = Date.now()): AttentionIssue[] {
  const issues: AttentionIssue[] = [];
  if (!article.image?.src) issues.push({ code: 'missing-image', label: 'No featured image' });
  else if (!article.image.alt.trim()) issues.push({ code: 'missing-alt', label: 'Featured image has no alt text' });
  for (const lang of ['en', 'bn'] as const) {
    const v = article.versions[lang];
    if (!v) {
      issues.push({ code: 'missing-translation', label: lang === 'bn' ? 'Bangla version missing' : 'English version missing', lang });
      continue;
    }
    if (!v.excerpt.trim()) issues.push({ code: 'missing-excerpt', label: `${lang.toUpperCase()} excerpt missing`, lang });
    if (!v.seo.metaDescription.trim()) issues.push({ code: 'missing-seo', label: `${lang.toUpperCase()} meta description missing`, lang });
    if (v.status === 'scheduled' && v.scheduledFor && new Date(v.scheduledFor).getTime() < now) {
      issues.push({ code: 'schedule-passed', label: `${lang.toUpperCase()} scheduled time has passed`, lang });
    }
  }
  return issues;
}

/** Issues that block publishing (as opposed to warnings). */
export function needsAttention(article: AdminArticle, now = Date.now()): boolean {
  return attentionIssues(article, now).some((i) => i.code !== 'missing-translation' || article.origin === 'newsroom');
}

export function campaignStatus(c: Campaign, now = Date.now()): CampaignStatus {
  if (c.paused) return 'paused';
  const start = new Date(c.startsAt).getTime();
  const end = new Date(c.endsAt).getTime();
  if (now < start) return 'scheduled';
  if (now > end) return 'expired';
  return 'active';
}

export function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
