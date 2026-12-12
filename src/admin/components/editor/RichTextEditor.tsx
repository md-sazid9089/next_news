'use client';

import {
  Bold, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Maximize2, Minimize2, MoreHorizontal, Quote, Redo2,
  RemoveFormatting, Rows3, Search, Table, Undo2, Youtube,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FACEBOOK_URL } from '@/cms/sanitize';
import { staffBodyHtml, staffImageSrc, storedBodyHtml } from '../../data/service';
import type { Lang, MediaAsset } from '../../types';
import { wordCount } from '../../utils';
import { MediaPicker } from './MediaPicker';
import styles from './editor.module.css';

interface Props {
  value: string;
  onChange: (html: string) => void;
  lang: Lang;
  labelId: string;
  invalid?: boolean;
  placeholder?: string;
}

function Tool({ label, icon, onAction, extra, pressed }: { label: string; icon: ReactNode; onAction: () => void; extra?: boolean; pressed?: boolean }) {
  return (
    <button
      type="button"
      className={`${styles.tool} ${extra ? styles.extra : ''}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onAction}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
    >
      {icon}
    </button>
  );
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Accepts the usual YouTube address forms and returns the 11-character video id. */
export function youtubeId(url: string): string | null {
  const m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url.trim());
  return m ? m[1]! : null;
}

/**
 * Dependency-free rich text field (contentEditable + execCommand). Everything it produces passes the same allow-list
 * sanitiser the server applies on save (src/cms/sanitize.ts). Pasting always inserts plain text, so formatting copied
 * from Word or web pages never sneaks in.
 */
export function RichTextEditor({ value, onChange, lang, labelId, invalid, placeholder }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const saved = useRef<Range | null>(null);
  const [full, setFull] = useState(false);
  const [more, setMore] = useState(false);
  const [finding, setFinding] = useState(false);
  const [find, setFind] = useState('');
  const [replace, setReplace] = useState('');
  const [found, setFound] = useState<string>('');
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    const el = ref.current;
    const shown = staffBodyHtml(value);
    if (el && el.innerHTML !== shown) el.innerHTML = shown;
  }, [value]);

  useEffect(() => {
    if (!full) return;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [full]);

  const emit = () => onChange(storedBodyHtml(ref.current?.innerHTML ?? ''));

  const run = (command: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, arg);
    emit();
  };

  const remember = () => {
    const sel = window.getSelection();
    if (sel?.rangeCount && ref.current?.contains(sel.anchorNode)) saved.current = sel.getRangeAt(0).cloneRange();
  };
  const insertHtml = (html: string) => {
    ref.current?.focus();
    const sel = window.getSelection();
    if (saved.current && sel) {
      sel.removeAllRanges();
      sel.addRange(saved.current);
    }
    document.execCommand('insertHTML', false, html);
    saved.current = null;
    emit();
  };

  const insertImage = (asset: MediaAsset) => {
    setPicking(false);
    // Cloudinary images are stored by their public `/img/<id>/w1200` address; older uploads keep their `/media/` path.
    const stored = asset.src.startsWith('/img/') ? `/img/${asset.id}/w1200` : asset.src;
    const caption = [asset.caption, asset.credit && `Photo: ${asset.credit}`].filter(Boolean).join(' ');
    insertHtml(
      `<figure><img src="${escapeHtml(staffImageSrc(stored))}" alt="${escapeHtml(asset.alt)}">${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ''}</figure><p><br></p>`,
    );
  };

  const insertTable = () => {
    const answer = window.prompt('Table size as columns × rows (for example 3x4)', '3x3');
    const m = answer && /^(\d{1,2})\s*[x×*,]\s*(\d{1,2})$/i.exec(answer.trim());
    if (!m) return;
    const cols = Math.min(Math.max(Number(m[1]), 1), 8);
    const rows = Math.min(Math.max(Number(m[2]), 1), 30);
    const head = `<thead><tr>${'<th>Heading</th>'.repeat(cols)}</tr></thead>`;
    const body = `<tbody>${`<tr>${'<td><br></td>'.repeat(cols)}</tr>`.repeat(rows)}</tbody>`;
    insertHtml(`<table>${head}${body}</table><p><br></p>`);
  };

  const addRow = () => {
    const sel = window.getSelection();
    const node = sel?.anchorNode;
    const row = (node instanceof Element ? node : node?.parentElement)?.closest('tr');
    if (!row || !ref.current?.contains(row)) {
      window.alert('Put the cursor in a table row first.');
      return;
    }
    const copy = document.createElement('tr');
    for (let i = 0; i < row.children.length; i += 1) copy.appendChild(document.createElement('td')).appendChild(document.createElement('br'));
    if (row.parentElement?.tagName === 'THEAD') row.closest('table')?.querySelector('tbody')?.prepend(copy);
    else row.after(copy);
    emit();
  };

  const insertEmbed = () => {
    const url = window.prompt('YouTube or Facebook post/video address');
    if (!url) return;
    const id = youtubeId(url);
    if (id) {
      insertHtml(`<figure data-embed="youtube" data-id="${id}"><p>YouTube: ${escapeHtml(url.trim())}</p></figure><p><br></p>`);
      return;
    }
    const plain = url.trim().split('#')[0]!;
    if (FACEBOOK_URL.test(plain)) {
      insertHtml(`<figure data-embed="facebook" data-url="${escapeHtml(plain)}"><p>Facebook: ${escapeHtml(plain)}</p></figure><p><br></p>`);
      return;
    }
    window.alert('Only YouTube videos and public Facebook posts or videos can be embedded.');
  };

  /** Replaces inside text only, so tags and links are never touched. */
  const textNodes = () => {
    const walker = document.createTreeWalker(ref.current!, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    return nodes;
  };
  const count = (needle: string) => (needle ? textNodes().reduce((n, t) => n + t.data.split(needle).length - 1, 0) : 0);
  const replaceAll = () => {
    if (!find || !ref.current) return;
    let n = 0;
    for (const t of textNodes()) {
      const parts = t.data.split(find);
      if (parts.length > 1) {
        n += parts.length - 1;
        t.data = parts.join(replace);
      }
    }
    setFound(n ? `Replaced ${n}` : 'No matches');
    if (n) emit();
  };

  return (
    <div className={`${styles.rte} ${invalid ? styles.rteInvalid : ''} ${full ? styles.rteFull : ''}`}>
      <div className={`${styles.toolbar} ${more ? styles.toolbarOpen : ''}`} role="toolbar" aria-label="Formatting" aria-controls={`${labelId}-body`}>
        <Tool label="Bold" icon={<Bold size={15} />} onAction={() => run('bold')} />
        <Tool label="Italic" icon={<Italic size={15} />} onAction={() => run('italic')} />
        <span className={styles.sep} />
        <Tool label="Heading" icon={<Heading2 size={15} />} onAction={() => run('formatBlock', '<h2>')} />
        <Tool label="Subheading" icon={<Heading3 size={15} />} onAction={() => run('formatBlock', '<h3>')} extra />
        <Tool label="Paragraph" icon={<span className={styles.pTool}>¶</span>} onAction={() => run('formatBlock', '<p>')} extra />
        <Tool label="Block quote" icon={<Quote size={15} />} onAction={() => run('formatBlock', '<blockquote>')} extra />
        <span className={styles.sep} />
        <Tool label="Bulleted list" icon={<List size={15} />} onAction={() => run('insertUnorderedList')} />
        <Tool label="Numbered list" icon={<ListOrdered size={15} />} onAction={() => run('insertOrderedList')} extra />
        <Tool
          label="Insert link"
          icon={<Link2 size={15} />}
          onAction={() => {
            const url = window.prompt('Link URL (https://… or /path)');
            if (url && /^(https?:\/\/|\/|mailto:)/i.test(url.trim())) run('createLink', url.trim());
          }}
        />
        <span className={`${styles.sep} ${styles.extra}`} />
        <Tool label="Insert image from Media Library" icon={<ImagePlus size={15} />} onAction={() => { remember(); setPicking(true); }} />
        <Tool label="Insert table" icon={<Table size={15} />} onAction={() => { remember(); insertTable(); }} extra />
        <Tool label="Add table row" icon={<Rows3 size={15} />} onAction={addRow} extra />
        <Tool label="Embed YouTube or Facebook" icon={<Youtube size={15} />} onAction={() => { remember(); insertEmbed(); }} extra />
        <span className={`${styles.sep} ${styles.extra}`} />
        <Tool label="Find and replace" icon={<Search size={15} />} onAction={() => setFinding((f) => !f)} pressed={finding} extra />
        <Tool label="Clear formatting" icon={<RemoveFormatting size={15} />} onAction={() => run('removeFormat')} extra />
        <Tool label={full ? 'Exit full screen' : 'Full screen'} icon={full ? <Minimize2 size={15} /> : <Maximize2 size={15} />} onAction={() => setFull((f) => !f)} pressed={full} extra />
        <span className={styles.sep} />
        <Tool label="Undo" icon={<Undo2 size={15} />} onAction={() => run('undo')} />
        <Tool label="Redo" icon={<Redo2 size={15} />} onAction={() => run('redo')} extra />
        <button type="button" className={`${styles.tool} ${styles.moreTool}`} onClick={() => setMore((m) => !m)} aria-expanded={more} aria-label="More tools" title="More tools">
          <MoreHorizontal size={15} />
        </button>
        <span className={styles.words} aria-live="polite">{wordCount(value)} words</span>
      </div>
      {finding && (
        <div className={styles.findBar} role="search">
          <input value={find} onChange={(e) => { setFind(e.target.value); setFound(e.target.value ? `${count(e.target.value)} found` : ''); }} placeholder="Find" aria-label="Find" lang={lang} />
          <input value={replace} onChange={(e) => setReplace(e.target.value)} placeholder="Replace with" aria-label="Replace with" lang={lang} />
          <button type="button" onClick={replaceAll} disabled={!find}>Replace all</button>
          <span aria-live="polite">{found}</span>
        </div>
      )}
      <div
        ref={ref}
        id={`${labelId}-body`}
        className={styles.surface}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-labelledby={labelId}
        aria-invalid={invalid || undefined}
        lang={lang}
        data-placeholder={placeholder}
        onInput={emit}
        onBlur={remember}
        onPaste={(e) => {
          e.preventDefault();
          document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
        }}
      />
      <MediaPicker open={picking} onClose={() => setPicking(false)} onPick={insertImage} title="Insert image into the story" />
    </div>
  );
}
