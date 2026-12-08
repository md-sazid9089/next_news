import { AlertTriangle, CheckCircle2, Info, Inbox, ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './Button';
import styles from './ui.module.css';

export function EmptyState({ title, text, action, icon }: { title: string; text?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className={styles.state} role="status">
      <span className={styles.stateIcon} aria-hidden>{icon ?? <Inbox size={22} />}</span>
      <p className={styles.stateTitle}>{title}</p>
      {text && <p className={styles.stateText}>{text}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry, title = 'Something went wrong' }: { error: unknown; onRetry?: () => void; title?: string }) {
  const message = error instanceof Error ? error.message : 'An unexpected error occurred.';
  return (
    <div className={`${styles.state} ${styles.stateError}`} role="alert">
      <span className={styles.stateIcon} aria-hidden><AlertTriangle size={22} /></span>
      <p className={styles.stateTitle}>{title}</p>
      <p className={styles.stateText}>{message}</p>
      {onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function Skeleton({ width = '100%', height = 14, radius }: { width?: number | string; height?: number | string; radius?: number }) {
  return <span className={styles.skeleton} style={{ width, height, borderRadius: radius }} aria-hidden />;
}

export function LoadingRows({ rows = 6, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div className={styles.skeletonRows} role="status" aria-live="polite">
      <span className="sr-only">{label}…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Skeleton width={44} height={32} radius={4} />
          <div style={{ flex: 1, display: 'grid', gap: 6 }}>
            <Skeleton width={`${70 - (i % 3) * 12}%`} />
            <Skeleton width="30%" height={10} />
          </div>
        </div>
      ))}
    </div>
  );
}

const NOTICE_ICON = { info: Info, warning: AlertTriangle, error: ShieldAlert, success: CheckCircle2 };

export function Notice({ tone = 'info', children, action }: { tone?: keyof typeof NOTICE_ICON; children: ReactNode; action?: ReactNode }) {
  const Icon = NOTICE_ICON[tone];
  return (
    <div className={`${styles.notice} ${styles[`notice-${tone}`]}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon size={16} aria-hidden />
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
      {action}
    </div>
  );
}
