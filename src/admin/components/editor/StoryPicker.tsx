'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';
import { adminService } from '../../data/service';
import { useAsync, useDebounced } from '../../hooks/useAsync';
import { LANG_LABEL, type AdminArticle, type Lang } from '../../types';
import { headlineOf } from '../../utils';
import { Button, EmptyState, ErrorState, LoadingRows, Modal, Pagination, StatusBadge, TextInput, ui } from '../ui';
import s from '../../screens/screens.module.css';

/** Picks a story for a homepage slot from articles that have a version in the edition language. */
export function StoryPicker({ open, lang, onClose, onPick, currentId }: { open: boolean; lang: Lang; onClose: () => void; onPick: (a: AdminArticle) => void; currentId?: string | null }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const list = useAsync(
    () => (open ? adminService.listArticles({ search: q, lang, status: 'all', page, pageSize: 8 }) : Promise.resolve(null)),
    [open, q, lang, page],
  );
  return (
    <Modal open={open} onClose={onClose} title={`Choose a story · ${LANG_LABEL[lang]} edition`} wide>
      <div className={ui.searchBox} style={{ marginBottom: 12 }}>
        <Search size={15} aria-hidden />
        <TextInput type="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search headlines or IDs" aria-label="Search stories" data-autofocus />
      </div>
      {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : list.loading || !list.data ? <LoadingRows rows={4} /> : list.data.items.length === 0 ? (
        <EmptyState title="No stories found" text={`Only articles with a ${LANG_LABEL[lang]} version can be placed on this edition.`} />
      ) : (
        <>
          <ul className={s.list} style={{ border: '1px solid var(--a-border)', borderRadius: 6 }}>
            {list.data.items.map((a) => {
              const v = a.versions[lang]!;
              return (
                <li key={a.id} className={s.listItem} style={{ alignItems: 'center' }}>
                  {a.image?.src ? <img src={a.image.src} alt="" className={s.thumb} /> : <span className={s.thumbEmpty} />}
                  <div className={s.listMain}>
                    <p className={s.listTitle} lang={lang}>{headlineOf(a, lang)}</p>
                    <p className={s.listMeta}><span>{a.id}</span><StatusBadge status={v.status} /></p>
                  </div>
                  <Button size="sm" variant={a.id === currentId ? 'secondary' : 'primary'} disabled={a.id === currentId} onClick={() => onPick(a)}>
                    {a.id === currentId ? 'Current' : 'Place'}
                  </Button>
                </li>
              );
            })}
          </ul>
          <Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} pageSize={list.data.pageSize} onChange={setPage} label="stories" />
        </>
      )}
    </Modal>
  );
}
