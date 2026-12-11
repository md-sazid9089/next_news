'use client';

import { Bold, Heading2, Heading3, Italic, Link2, List, ListOrdered, Quote, Redo2, RemoveFormatting, Undo2 } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Lang } from '../../types';
import { wordCount } from '../../utils';
import styles from './editor.module.css';

interface Props {
  value: string;
  onChange: (html: string) => void;
  lang: Lang;
  labelId: string;
  invalid?: boolean;
  placeholder?: string;
}

function Tool({ label, icon, onAction }: { label: string; icon: ReactNode; onAction: () => void }) {
  return (
    <button type="button" className={styles.tool} onMouseDown={(e) => e.preventDefault()} onClick={onAction} title={label} aria-label={label}>
      {icon}
    </button>
  );
}

/**
 * Lightweight dependency-free rich text field (contentEditable + execCommand).
 * Output is passed through `sanitizeHtml` before saving. A production build
 * should swap this for a schema-based editor (e.g. Lexical or ProseMirror).
 */
export function RichTextEditor({ value, onChange, lang, labelId, invalid, placeholder }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (el && el.innerHTML !== value) el.innerHTML = value;
  }, [value]);

  const run = (command: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, arg);
    onChange(ref.current?.innerHTML ?? '');
  };


  return (
    <div className={`${styles.rte} ${invalid ? styles.rteInvalid : ''}`}>
      <div className={styles.toolbar} role="toolbar" aria-label="Formatting" aria-controls={`${labelId}-body`}>
        <Tool label="Bold" icon={<Bold size={15} />} onAction={() => run('bold')} />
        <Tool label="Italic" icon={<Italic size={15} />} onAction={() => run('italic')} />
        <span className={styles.sep} />
        <Tool label="Heading" icon={<Heading2 size={15} />} onAction={() => run('formatBlock', '<h2>')} />
        <Tool label="Subheading" icon={<Heading3 size={15} />} onAction={() => run('formatBlock', '<h3>')} />
        <Tool label="Paragraph" icon={<span className={styles.pTool}>¶</span>} onAction={() => run('formatBlock', '<p>')} />
        <Tool label="Block quote" icon={<Quote size={15} />} onAction={() => run('formatBlock', '<blockquote>')} />
        <span className={styles.sep} />
        <Tool label="Bulleted list" icon={<List size={15} />} onAction={() => run('insertUnorderedList')} />
        <Tool label="Numbered list" icon={<ListOrdered size={15} />} onAction={() => run('insertOrderedList')} />
        <Tool
          label="Insert link"
          icon={<Link2 size={15} />}
          onAction={() => {
            const url = window.prompt('Link URL (https://… or /path)');
            if (url && /^(https?:\/\/|\/|mailto:)/i.test(url.trim())) run('createLink', url.trim());
          }}
        />
        <Tool label="Clear formatting" icon={<RemoveFormatting size={15} />} onAction={() => run('removeFormat')} />
        <span className={styles.sep} />
        <Tool label="Undo" icon={<Undo2 size={15} />} onAction={() => run('undo')} />
        <Tool label="Redo" icon={<Redo2 size={15} />} onAction={() => run('redo')} />
        <span className={styles.words} aria-live="polite">{wordCount(value)} words</span>
      </div>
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
        onInput={(e) => onChange(e.currentTarget.innerHTML)}
        onPaste={(e) => {
          e.preventDefault();
          document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
        }}
      />
    </div>
  );
}
