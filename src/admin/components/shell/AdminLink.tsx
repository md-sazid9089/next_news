'use client';

import Link from 'next/link';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { useAdmin } from './AdminContext';

/** Link to an admin screen (path relative to the private base) that respects unsaved-change guards. */
export function AdminLink({ to, children, ...rest }: { to: string; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const { href, navigate, isDirty } = useAdmin();
  const target = href(to);
  return (
    <Link
      href={target}
      {...rest}
      onClick={(e) => {
        rest.onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        if (isDirty()) {
          e.preventDefault();
          navigate(target);
        }
      }}
    >
      {children}
    </Link>
  );
}
