'use client';

import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, LoadingRows, Modal, PageHeader, Switch, Tabs, TextArea, TextInput, ui, useToast } from '../components/ui';
import { adminService } from '../data/service';
import { useAsync } from '../hooks/useAsync';
import type { AdminCategory, AdminTag } from '../types';
import { slugify } from '../utils';
import s from './screens.module.css';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function TaxonomyScreen() {
  const [tab, setTab] = useState<'categories' | 'tags'>('categories');
  return (
    <>
      <PageHeader eyebrow="Site" title="Categories & Tags" description="Sections, subsections and topic tags used for navigation, URLs and filtering." />
      <Card flush>
        <div style={{ padding: '0 12px' }}>
          <Tabs idPrefix="tax" label="Taxonomy" value={tab} onChange={setTab} items={[{ id: 'categories', label: 'Categories' }, { id: 'tags', label: 'Tags' }]} />
        </div>
        <div id="tax-panel" role="tabpanel" aria-labelledby={`tax-tab-${tab}`}>
          {tab === 'categories' ? <Categories /> : <Tags />}
        </div>
      </Card>
    </>
  );
}

function useFiltered<T extends { name: string; slug: string; nameBn: string }>(items: T[] | undefined, q: string) {
  return useMemo(() => (items ?? []).filter((i) => !q || `${i.name} ${i.slug} ${i.nameBn}`.toLowerCase().includes(q.toLowerCase())), [items, q]);
}

function Categories() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ cat: AdminCategory; original?: string } | null>(null);
  const [deleting, setDeleting] = useState<AdminCategory | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useAsync(() => adminService.listCategories(), []);
  const rows = useFiltered(list.data, search);

  const remove = async () => {
    setBusy(true);
    try {
      await adminService.deleteCategory(deleting!.slug);
      toast(`Deleted ${deleting!.name}.`);
      list.reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };

  return (
    <>
      <div className={ui.toolbar} role="search">
        <div className={ui.searchBox}>
          <Search size={15} aria-hidden />
          <TextInput type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search categories" aria-label="Search categories" />
        </div>
        <Button variant="primary" icon={<Plus size={15} aria-hidden />} onClick={() => setEditing({ cat: { slug: '', name: '', nameBn: '', description: '', inMainNav: false, subcategories: [] } })}>New category</Button>
      </div>
      {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : list.loading ? <LoadingRows rows={6} /> : rows.length === 0 ? <EmptyState title="No categories found" /> : (
        <div className={ui.tableWrap}>
          <table className={`${ui.table} ${ui.stackTable}`}>
            <thead><tr><th scope="col">Category</th><th scope="col">Slug</th><th scope="col">Subcategories</th><th scope="col">Navigation</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.slug} data-testid="category-row">
                  <td data-label="Category"><strong>{c.name}</strong><div className={s.sub} lang="bn">{c.nameBn}</div></td>
                  <td data-label="Slug"><code>/{c.slug}</code></td>
                  <td data-label="Subcategories">
                    <div className={s.chips} style={{ marginTop: 0 }}>{c.subcategories.length ? c.subcategories.slice(0, 5).map((sc) => <Badge key={sc.slug} plain>{sc.name}</Badge>) : <span className={s.muted}>None</span>}{c.subcategories.length > 5 && <Badge plain>+{c.subcategories.length - 5}</Badge>}</div>
                  </td>
                  <td data-label="Navigation">{c.inMainNav ? <Badge tone="green">Main menu</Badge> : <Badge>Hidden</Badge>}</td>
                  <td>
                    <div className={ui.rowActions}>
                      <Button size="sm" variant="ghost" iconOnly icon={<Pencil size={15} aria-hidden />} onClick={() => setEditing({ cat: c, original: c.slug })}>{`Edit ${c.name}`}</Button>
                      <Button size="sm" variant="ghost" iconOnly icon={<Trash2 size={15} aria-hidden />} onClick={() => setDeleting(c)}>{`Delete ${c.name}`}</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <CategoryForm key={editing.original ?? 'new'} initial={editing.cat} original={editing.original} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} />}
      <ConfirmDialog open={deleting !== null} title={`Delete ${deleting?.name ?? ''}?`} message="Categories that still contain articles cannot be deleted. Subcategories are removed with the category." confirmLabel="Delete category" busy={busy} onCancel={() => setDeleting(null)} onConfirm={remove} />
    </>
  );
}

function CategoryForm({ initial, original, onClose, onSaved }: { initial: AdminCategory; original?: string; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [cat, setCat] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const dirty = JSON.stringify(cat) !== JSON.stringify(initial);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!cat.name.trim()) e.name = 'Name is required.';
    if (!cat.nameBn.trim()) e.nameBn = 'Bangla name is required.';
    if (!SLUG.test(cat.slug)) e.slug = 'Use lowercase letters, numbers and hyphens.';
    cat.subcategories.forEach((sc, i) => { if (!sc.name.trim() || !SLUG.test(sc.slug)) e[`sub-${i}`] = 'Each subcategory needs a name and valid slug.'; });
    if (new Set(cat.subcategories.map((sc) => sc.slug)).size !== cat.subcategories.length) e.subs = 'Subcategory slugs must be unique.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await adminService.saveCategory(cat, original);
      toast(`${cat.name} saved.`);
      onSaved();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Modal open title={original ? `Edit ${initial.name}` : 'New category'} onClose={() => (dirty ? setConfirmClose(true) : onClose())} wide footer={<><Button onClick={() => (dirty ? setConfirmClose(true) : onClose())} disabled={busy}>Cancel</Button><Button variant="primary" onClick={submit} busy={busy} disabled={!dirty}>Save category</Button></>}>
        <div className={ui.formGrid}>
          <Field label="Name (English)" required error={errors.name}>{(p) => <TextInput {...p} value={cat.name} onChange={(e) => setCat({ ...cat, name: e.target.value, slug: original ? cat.slug : slugify(e.target.value) })} data-autofocus />}</Field>
          <Field label="Name (Bangla)" required error={errors.nameBn}>{(p) => <TextInput {...p} lang="bn" value={cat.nameBn} onChange={(e) => setCat({ ...cat, nameBn: e.target.value })} />}</Field>
          <Field label="Slug" required error={errors.slug} hint={original && cat.slug !== original ? 'Changing the slug changes public URLs. Add a redirect.' : 'Used in URLs, e.g. /business'}>{(p) => <TextInput {...p} value={cat.slug} onChange={(e) => setCat({ ...cat, slug: e.target.value })} />}</Field>
          <div className={ui.field} style={{ justifyContent: 'flex-end', paddingBottom: 8 }}><Switch checked={cat.inMainNav} onChange={(v) => setCat({ ...cat, inMainNav: v })} label="Show in main navigation" /></div>
          <Field label="Description" className={ui.full}>{(p) => <TextArea {...p} rows={2} value={cat.description} onChange={(e) => setCat({ ...cat, description: e.target.value })} />}</Field>
          <div className={ui.full}>
            <p className={ui.label} style={{ margin: '0 0 8px' }}>Subcategories</p>
            {errors.subs && <p className={ui.error}>{errors.subs}</p>}
            <div className={s.stack} style={{ gap: 8 }}>
              {cat.subcategories.map((sc, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) auto', gap: 8, alignItems: 'start' }}>
                  <TextInput aria-label={`Subcategory ${i + 1} name`} placeholder="Name" value={sc.name} aria-invalid={errors[`sub-${i}`] ? true : undefined} onChange={(e) => setCat({ ...cat, subcategories: cat.subcategories.map((x, k) => (k === i ? { ...x, name: e.target.value, slug: x.slug || slugify(e.target.value) } : x)) })} />
                  <TextInput aria-label={`Subcategory ${i + 1} Bangla name`} placeholder="বাংলা নাম" lang="bn" value={sc.nameBn} onChange={(e) => setCat({ ...cat, subcategories: cat.subcategories.map((x, k) => (k === i ? { ...x, nameBn: e.target.value } : x)) })} />
                  <TextInput aria-label={`Subcategory ${i + 1} slug`} placeholder="slug" value={sc.slug} aria-invalid={errors[`sub-${i}`] ? true : undefined} onChange={(e) => setCat({ ...cat, subcategories: cat.subcategories.map((x, k) => (k === i ? { ...x, slug: e.target.value } : x)) })} />
                  <Button variant="ghost" iconOnly icon={<X size={15} aria-hidden />} onClick={() => setCat({ ...cat, subcategories: cat.subcategories.filter((_, k) => k !== i) })}>{`Remove subcategory ${sc.name || i + 1}`}</Button>
                </div>
              ))}
              <div><Button size="sm" icon={<Plus size={14} aria-hidden />} onClick={() => setCat({ ...cat, subcategories: [...cat.subcategories, { slug: '', name: '', nameBn: '' }] })}>Add subcategory</Button></div>
            </div>
          </div>
        </div>
      </Modal>
      <ConfirmDialog open={confirmClose} title="Discard changes?" message="This category has unsaved changes." confirmLabel="Discard" onCancel={() => setConfirmClose(false)} onConfirm={() => { setConfirmClose(false); onClose(); }} />
    </>
  );
}

function Tags() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ tag: AdminTag; original?: string } | null>(null);
  const [deleting, setDeleting] = useState<(AdminTag & { count: number }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const list = useAsync(() => adminService.listTags(), []);
  const rows = useFiltered(list.data, search);

  const save = async () => {
    const t = editing!.tag;
    const e: Record<string, string> = {};
    if (!t.name.trim()) e.name = 'Name is required.';
    if (!SLUG.test(t.slug)) e.slug = 'Use lowercase letters, numbers and hyphens.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await adminService.saveTag(t, editing!.original);
      toast(`Tag “${t.name}” saved.`);
      setEditing(null);
      list.reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await adminService.deleteTag(deleting!.slug);
      toast(`Tag “${deleting!.name}” deleted.`);
      list.reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };

  return (
    <>
      <div className={ui.toolbar} role="search">
        <div className={ui.searchBox}>
          <Search size={15} aria-hidden />
          <TextInput type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tags" aria-label="Search tags" />
        </div>
        <Button variant="primary" icon={<Plus size={15} aria-hidden />} onClick={() => { setErrors({}); setEditing({ tag: { slug: '', name: '', nameBn: '' } }); }}>New tag</Button>
      </div>
      {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : list.loading ? <LoadingRows rows={6} /> : rows.length === 0 ? <EmptyState title={search ? 'No tags match' : 'No tags yet'} /> : (
        <div className={ui.tableWrap}>
          <table className={`${ui.table} ${ui.stackTable}`}>
            <thead><tr><th scope="col">Tag</th><th scope="col">Bangla</th><th scope="col">Slug</th><th scope="col">Articles</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.slug} data-testid="tag-row">
                  <td data-label="Tag"><strong>{t.name}</strong></td>
                  <td data-label="Bangla" lang="bn">{t.nameBn || <span className={s.muted}>—</span>}</td>
                  <td data-label="Slug"><code>{t.slug}</code></td>
                  <td data-label="Articles">{t.count}</td>
                  <td>
                    <div className={ui.rowActions}>
                      <Button size="sm" variant="ghost" iconOnly icon={<Pencil size={15} aria-hidden />} onClick={() => { setErrors({}); setEditing({ tag: t, original: t.slug }); }}>{`Edit ${t.name}`}</Button>
                      <Button size="sm" variant="ghost" iconOnly icon={<Trash2 size={15} aria-hidden />} onClick={() => setDeleting(t)}>{`Delete ${t.name}`}</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={editing !== null} title={editing?.original ? 'Edit tag' : 'New tag'} onClose={() => setEditing(null)} footer={<><Button onClick={() => setEditing(null)} disabled={busy}>Cancel</Button><Button variant="primary" onClick={save} busy={busy}>Save tag</Button></>}>
        {editing && (
          <div className={s.stack} style={{ gap: 14 }}>
            <Field label="Name" required error={errors.name}>{(p) => <TextInput {...p} value={editing.tag.name} onChange={(e) => setEditing({ ...editing, tag: { ...editing.tag, name: e.target.value, slug: editing.original ? editing.tag.slug : slugify(e.target.value) } })} data-autofocus />}</Field>
            <Field label="Bangla name">{(p) => <TextInput {...p} lang="bn" value={editing.tag.nameBn} onChange={(e) => setEditing({ ...editing, tag: { ...editing.tag, nameBn: e.target.value } })} />}</Field>
            <Field label="Slug" required error={errors.slug}>{(p) => <TextInput {...p} value={editing.tag.slug} onChange={(e) => setEditing({ ...editing, tag: { ...editing.tag, slug: e.target.value } })} />}</Field>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={deleting !== null} title={`Delete tag “${deleting?.name ?? ''}”?`} message={deleting ? `It will be removed from ${deleting.count} article${deleting.count === 1 ? '' : 's'}.` : ''} confirmLabel="Delete tag" busy={busy} onCancel={() => setDeleting(null)} onConfirm={remove} />
    </>
  );
}
