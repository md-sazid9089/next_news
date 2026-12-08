'use client';

import Link from 'next/link';
import { LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './ui.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';

interface Common {
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  icon?: ReactNode;
  iconOnly?: boolean;
  busy?: boolean;
}

export function buttonClass({ variant = 'secondary', size = 'md', iconOnly = false }: Common, extra?: string) {
  return [styles.button, styles[variant], size === 'sm' && styles.sm, iconOnly && styles.iconOnly, extra].filter(Boolean).join(' ');
}

export function Button({ variant, size, icon, iconOnly, busy, children, className, disabled, type = 'button', ...rest }: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={buttonClass({ variant, size, iconOnly }, className)} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
      {busy ? <LoaderCircle size={15} className={styles.spin} aria-hidden /> : icon}
      {iconOnly ? <span className="sr-only">{children}</span> : children}
    </button>
  );
}

export function ButtonLink({ href, variant, size, icon, iconOnly, children, className, external, onClick }: Common & { href: string; children: ReactNode; className?: string; external?: boolean; onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void }) {
  const cls = buttonClass({ variant, size, iconOnly }, className);
  const content = (
    <>
      {icon}
      {iconOnly ? <span className="sr-only">{children}</span> : children}
    </>
  );
  if (external) {
    return (
      <a href={href} className={cls} target="_blank" rel="noopener noreferrer" onClick={onClick}>
        {content}
      </a>
    );
  }
  return (
    <Link href={href} className={cls} onClick={onClick}>
      {content}
    </Link>
  );
}
