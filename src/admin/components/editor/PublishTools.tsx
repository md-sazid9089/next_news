'use client';

import { Copy, ExternalLink, History, Share2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ArticleRevision } from '../../data/contract';
import { adminService } from '../../data/service';
import { LANG_LABEL, type ArticleVersion, type Lang } from '../../types';
import { formatDateTime, stripHtml } from '../../utils';
import { Button, Card, TextArea, useToast } from '../ui';

/** The reader-facing address of a published version, on whichever site (preview or production) the console runs. */
export function publicUrl(version: ArticleVersion): string {
  try {
    const path = new URL(version.seo.canonicalUrl).pathname;
    return new URL(path, window.location.origin).toString();
  } catch {
    return version.seo.canonicalUrl;
  }
}

/** A plain, editable caption: headline, short description and link. No AI involved. */
export function facebookCaption(version: ArticleVersion, url: string): string {
  const summary = (version.excerpt || stripHtml(version.body).slice(0, 200)).trim();
  return [version.headline.trim(), summary, url].filter(Boolean).join('\n\n');
}

/** Shown once a version is live: everything needed to share it on Facebook by hand. */
export function SharePanel({ version, lang }: { version: ArticleVersion; lang: Lang }) {
  const toast = useToast();
  const url = useMemo(() => publicUrl(version), [version]);
  const [caption, setCaption] = useState(() => facebookCaption(version, url));
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what} copied.`);
    } catch {
      toast('Copying is blocked in this browser. Select the text and copy it yourself.', 'error');
    }
  };
  return (
    <div data-testid={`share-panel-${lang}`} style={{ display: 'grid', gap: 8, marginTop: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        <a href={url} target="_blank" rel="noopener noreferrer"><Button size="sm" icon={<ExternalLink size={14} aria-hidden />}>View published article</Button></a>
        <Button size="sm" icon={<Copy size={14} aria-hidden />} onClick={() => copy(url, 'Article link')}>Copy article link</Button>
        <Button size="sm" icon={<Copy size={14} aria-hidden />} onClick={() => copy(caption, 'Facebook caption')}>Copy Facebook caption</Button>
        <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">
          <Button size="sm" variant="primary" icon={<Share2 size={14} aria-hidden />}>Share on Facebook</Button>
        </a>
      </div>
      <label style={{ fontSize: 12 }} htmlFor={`fb-caption-${lang}`}>Facebook caption ({LANG_LABEL[lang]}), edit before copying</label>
      <TextArea id={`fb-caption-${lang}`} rows={4} value={caption} onChange={(e) => setCaption(e.target.value)} lang={lang} />
      <div aria-label="Link preview" style={{ border: '1px solid var(--admin-border, #ddd)', borderRadius: 6, padding: 8, fontSize: 13 }}>
        <div style={{ opacity: 0.7, fontSize: 11, textTransform: 'uppercase' }}>{new URL(url, 'https://x.invalid').host}</div>
        <strong lang={lang}>{version.seo.ogTitle || version.headline}</strong>
        <div lang={lang} style={{ opacity: 0.8 }}>{(version.seo.ogDescription || version.excerpt).slice(0, 160)}</div>
      </div>
    </div>
  );
}

/** Earlier texts of this article. Restoring never overwrites history: it loads the text as an unsaved edit. */
export function RevisionHistory({ articleId, refreshKey, onRestore }: { articleId: string; refreshKey: string; onRestore: (lang: Lang, version: ArticleVersion) => void }) {
  const [items, setItems] = useState<ArticleRevision[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    adminService.listRevisions(articleId).then((r) => { if (live) { setItems(r); setFailed(false); } }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [articleId, refreshKey]);
  return (
    <Card title="Revision history" id="revisions">
      {failed ? <p>History could not load.</p> : items === null ? <p>Loading…</p> : items.length === 0 ? <p>No earlier versions yet. Each save keeps the previous text here.</p> : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }} data-testid="revision-list">
          {items.slice(0, 15).map((r) => (
            <li key={r.key} style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ minWidth: 0 }}>
                <span style={{ fontSize: 12, opacity: 0.75 }}>{LANG_LABEL[r.lang]} · replaced {formatDateTime(r.at)}</span>
                <br />
                <span lang={r.lang} style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.version.headline || 'Untitled'}</span>
              </span>
              <Button size="sm" variant="ghost" icon={<History size={14} aria-hidden />} onClick={() => onRestore(r.lang, r.version)}>Restore</Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
