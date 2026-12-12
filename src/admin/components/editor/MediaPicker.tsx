'use client';

import { Search } from 'lucide-react';
import { staffImageSrc } from '../../data/service';
import { useState } from 'react';
import { adminService } from '../../data/service';
import { useAsync, useDebounced } from '../../hooks/useAsync';
import type { MediaAsset } from '../../types';
import { EmptyState, ErrorState, LoadingRows, Modal, TextInput, ui } from '../ui';
import styles from './editor.module.css';

export function MediaPicker({ open, onClose, onPick, title = 'Choose featured image' }: { open: boolean; onClose: () => void; onPick: (asset: MediaAsset) => void; title?: string }) {
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const media = useAsync(() => (open ? adminService.listMedia({ kind: 'image', search: q }) : Promise.resolve([] as MediaAsset[])), [open, q]);
  return (
    <Modal open={open} onClose={onClose} title={title} wide>
      <div className={ui.searchBox} style={{ marginBottom: 14 }}>
        <Search size={15} aria-hidden />
        <TextInput type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by file name, alt text or caption" aria-label="Search images" />
      </div>
      {media.error ? <ErrorState error={media.error} onRetry={media.reload} /> : media.loading ? <LoadingRows rows={3} /> : !media.data?.length ? (
        <EmptyState title="No images found" text="Upload images in the Media Library first." />
      ) : (
        <ul className={styles.pickerGrid}>
          {media.data.map((m) => (
            <li key={m.id}>
              <button type="button" className={styles.pickerItem} onClick={() => onPick(m)}>
                <img src={staffImageSrc(m.thumb)} alt="" loading="lazy" />
                <span>{m.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
