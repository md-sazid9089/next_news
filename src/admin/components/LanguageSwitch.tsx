'use client';

import type { Lang } from '../types';
import { Button } from './ui';

export function LanguageSwitch({ value, onChange, disabled }: { value: Lang; onChange: (lang: Lang) => void; disabled?: boolean }) {
  return (
    <span role="group" aria-label="Language" style={{ display: 'inline-flex', gap: 6 }}>
      {(['en', 'bn'] as const).map((l) => <Button key={l} size="sm" disabled={disabled} variant={l === value ? 'primary' : 'secondary'} aria-pressed={l === value} onClick={() => onChange(l)}>{l === 'en' ? 'English' : 'বাংলা'}</Button>)}
    </span>
  );
}
