import type { ReactNode } from 'react';
import styles from './ui.module.css';

export function Card({ title, subtitle, actions, children, flush, className, id }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; flush?: boolean; className?: string; id?: string }) {
  return (
    <section className={[styles.card, className].filter(Boolean).join(' ')} aria-labelledby={title && id ? `${id}-title` : undefined} id={id}>
      {(title || actions) && (
        <header className={styles.cardHeader}>
          <div>
            {title && <h2 className={styles.cardTitle} id={id ? `${id}-title` : undefined}>{title}</h2>}
            {subtitle && <p className={styles.cardSubtitle}>{subtitle}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className={flush ? styles.cardFlush : styles.cardBody}>{children}</div>
    </section>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className={styles.pageHeader}>
      <div>
        {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
        <h1 className={styles.pageTitle}>{title}</h1>
        {description && <p className={styles.pageDescription}>{description}</p>}
      </div>
      {actions && <div className={styles.pageActions}>{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, meta, icon }: { label: string; value: ReactNode; meta?: ReactNode; icon?: ReactNode }) {
  return (
    <div className={`${styles.card} ${styles.stat}`}>
      <span className={styles.statLabel}>
        {icon && <span className={styles.statIcon} aria-hidden>{icon}</span>}
        {label}
      </span>
      <span className={styles.statValue}>{value}</span>
      {meta && <span className={styles.statMeta}>{meta}</span>}
    </div>
  );
}
