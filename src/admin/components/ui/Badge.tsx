import type { ReactNode } from 'react';
import type { ArticleStatus, CampaignStatus } from '../../types';
import styles from './ui.module.css';

export type Tone = 'green' | 'amber' | 'red' | 'blue' | 'violet' | 'gray';

export function Badge({ tone = 'gray', children, plain, title }: { tone?: Tone; children: ReactNode; plain?: boolean; title?: string }) {
  return (
    <span className={[styles.badge, styles[`tone-${tone}`], plain && styles.plain].filter(Boolean).join(' ')} title={title}>
      {children}
    </span>
  );
}

const STATUS: Record<ArticleStatus, { tone: Tone; label: string }> = {
  draft: { tone: 'gray', label: 'Draft' },
  ready: { tone: 'violet', label: 'In Review' },
  changes_requested: { tone: 'amber', label: 'Changes Requested' },
  scheduled: { tone: 'blue', label: 'Scheduled' },
  published: { tone: 'green', label: 'Published' },
  archived: { tone: 'gray', label: 'Archived' },
};

export function StatusBadge({ status, prefix }: { status: ArticleStatus | 'missing'; prefix?: string }) {
  if (status === 'missing') return <Badge tone="red">{prefix ? `${prefix} · ` : ''}Missing</Badge>;
  const s = STATUS[status];
  return <Badge tone={s.tone}>{prefix ? `${prefix} · ` : ''}{s.label}</Badge>;
}

export const statusLabel = (s: ArticleStatus) => STATUS[s].label;

const CAMPAIGN: Record<CampaignStatus, { tone: Tone; label: string }> = {
  active: { tone: 'green', label: 'Active' },
  scheduled: { tone: 'blue', label: 'Scheduled' },
  expired: { tone: 'gray', label: 'Expired' },
  paused: { tone: 'amber', label: 'Paused' },
};

export function CampaignBadge({ status }: { status: CampaignStatus }) {
  return <Badge tone={CAMPAIGN[status].tone}>{CAMPAIGN[status].label}</Badge>;
}
