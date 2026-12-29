'use client';

import { Plus } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { MAX_AUTHOR_NAME, authorNameProblem, cleanAuthorName, findAuthor, isBanglaName, otherNameProblem, searchAuthors, type AuthorOption } from '@/lib/authorNames';
import { Button, Field, TextInput } from '../ui';
import ed from './editor.module.css';

const ADD = 'add';

/**
 * Searchable author picker. Whoever may create authors (`onCreate` given) can also type a new name and add it with
 * Enter or the "+ Add author" row. Text that is neither picked nor added goes back to the selected author on leaving.
 */
export function AuthorField({ authors, value, selectedName, onSelect, onCreate }: {
  authors: readonly AuthorOption[];
  value: string;
  selectedName: string;
  onSelect: (id: string) => void;
  /** Stores the author and selects it; rejects with a message to show. */
  onCreate?: (name: string) => Promise<void>;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  /** What is being typed; null while the field simply shows the selected author. */
  const [text, setText] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const addingRef = useRef(false);

  const typed = cleanAuthorName(text ?? '');
  const matches = searchAuthors(authors, typed);
  const exact = findAuthor(authors, typed);
  const problem = typed && !exact ? authorNameProblem(typed) : null;
  const canAdd = Boolean(onCreate && typed && !exact && !problem);
  const rows = [...matches.map((a) => a.id), ...(canAdd ? [ADD] : [])];

  const show = () => {
    if (open) return;
    setOpen(true);
    setActive(text === null ? value : null);
  };
  const close = () => { setOpen(false); setActive(null); };
  const reset = () => { close(); setText(null); setError(null); };

  const type = (next: string) => {
    setText(next);
    setError(null);
    setOpen(true);
    // What Enter will do is always the highlighted row: the exact match, else adding the name, else the first match.
    const name = cleanAuthorName(next);
    const same = findAuthor(authors, name);
    if (!name) setActive(null);
    else if (same) setActive(same.id);
    else if (onCreate) setActive(authorNameProblem(name) ? null : ADD);
    else setActive(searchAuthors(authors, name)[0]?.id ?? null);
  };

  const add = async () => {
    if (!onCreate || addingRef.current) return;
    addingRef.current = true;
    setAdding(true);
    setError(null);
    try {
      await onCreate(typed);
      reset();
    } catch (err) {
      close();
      setError(err instanceof Error ? err.message : 'The author could not be added. Try again.');
    } finally {
      addingRef.current = false;
      setAdding(false);
    }
  };

  const choose = (row: string) => {
    if (addingRef.current) return;
    if (row === ADD) { void add(); return; }
    onSelect(row);
    reset();
  };

  const move = (step: 1 | -1) => {
    if (!open) { show(); return; }
    if (!rows.length) return;
    const at = active === null ? -1 : rows.indexOf(active);
    const next = rows[at === -1 ? (step === 1 ? 0 : rows.length - 1) : (at + step + rows.length) % rows.length]!;
    setActive(next);
    document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Enter that only confirms a word in a Bangla keyboard (IME) must not add a half-typed name.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      move(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (open && active && rows.includes(active)) choose(active);
      else if (exact) choose(exact.id);
      else if (canAdd) void add();
      else if (problem && onCreate) setError(problem);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      reset();
    }
  };

  return (
    <Field label="Author" error={error}>
      {(p) => (
        <div className={ed.combo}>
          <TextInput
            {...p}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={`${listId}-list`}
            aria-activedescendant={open && active && rows.includes(active) ? `${listId}-${active}` : undefined}
            aria-busy={adding}
            className={ed.comboInput}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="done"
            // Room for stray spaces; the name itself is limited to MAX_AUTHOR_NAME.
            maxLength={MAX_AUTHOR_NAME * 2}
            readOnly={adding}
            value={text ?? selectedName}
            placeholder={selectedName}
            onFocus={(e) => { if (text === null) e.target.select(); show(); }}
            onClick={show}
            onBlur={() => { if (addingRef.current || error) close(); else reset(); }}
            onChange={(e) => type(e.target.value)}
            onKeyDown={onKeyDown}
          />
          {/* Pressing a row must not take focus from the input, which would close the list first. */}
          <div className={ed.comboPopup} hidden={!open} onMouseDown={(e) => e.preventDefault()}>
            <ul id={`${listId}-list`} role="listbox" aria-label="Authors">
              {matches.map((a) => (
                <li key={a.id} id={`${listId}-${a.id}`} role="option" aria-selected={a.id === value} data-active={active === a.id || undefined} onClick={() => choose(a.id)}>
                  {a.name}
                  {a.otherName && <span lang={isBanglaName(a.otherName) ? 'bn' : 'en'}>{a.otherName}</span>}
                </li>
              ))}
              {canAdd && (
                <li id={`${listId}-${ADD}`} role="option" aria-selected={false} data-active={active === ADD || undefined} className={ed.comboAdd} onClick={() => choose(ADD)}>
                  <Plus size={14} aria-hidden /> {adding ? 'Adding author…' : <>Add author “{typed}”</>}
                </li>
              )}
            </ul>
            {problem && onCreate ? <p>{problem}</p> : !rows.length && <p>No matching author. A Super Admin can add new ones.</p>}
          </div>
        </div>
      )}
    </Field>
  );
}

/**
 * Second spelling of an author added in the newsroom: Bangla for an English name and the other way round. Each language
 * site then shows its own. Mount with a `key` of the author's id. Saved at once, apart from the article.
 */
export function AuthorOtherName({ author, autoFocus, onSave }: { author: AuthorOption; autoFocus: boolean; onSave: (otherName: string) => Promise<void> }) {
  const [text, setText] = useState(author.otherName ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const other = isBanglaName(author.name) ? 'English' : 'Bangla';
  const changed = cleanAuthorName(text) !== (author.otherName ?? '');

  const save = async () => {
    if (saving || !changed) return;
    const problem = otherNameProblem(author.name, text);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      await onSave(cleanAuthorName(text));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The name could not be saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Field label={`Author name in ${other}`} error={error} hint={author.otherName ? `Shown on the ${other} site.` : `Until you add it, the ${other} site shows “${author.name}”.`}>
      {(p) => (
        <div className={ed.otherName}>
          <TextInput
            {...p}
            lang={other === 'Bangla' ? 'bn' : 'en'}
            autoFocus={autoFocus}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="done"
            maxLength={MAX_AUTHOR_NAME * 2}
            readOnly={saving}
            value={text}
            onChange={(e) => { setText(e.target.value); setError(null); }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
              e.preventDefault();
              void save();
            }}
          />
          <Button onClick={save} busy={saving} disabled={saving || !changed}>Save name</Button>
        </div>
      )}
    </Field>
  );
}
