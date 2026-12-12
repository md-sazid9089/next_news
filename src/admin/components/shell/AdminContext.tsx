'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Permission } from '@/staff/rbac';
import { ConfirmDialog } from '../ui';

interface AdminContextValue {
  basePath: string;
  /** Builds a URL under the private admin base path. */
  href: (path?: string) => string;
  sessionExpiresAt: number;
  setSessionExpired: () => void;
  sessionExpired: boolean;
  /** Registers unsaved changes for a screen; navigation asks for confirmation while any are dirty. */
  setDirty: (key: string, dirty: boolean) => void;
  isDirty: () => boolean;
  /** Navigates within the admin, confirming first when there are unsaved changes. */
  navigate: (href: string) => void;
  /** Who is signed in. Shapes the UI only; the server checks every request. */
  principal: ConsolePrincipal;
  can: (permission: Permission) => boolean;
}

export interface ConsolePrincipal {
  kind: 'staff' | 'legacy';
  role: 'SUPER_ADMIN' | 'EDITOR' | 'JOURNALIST';
  name: string;
  email: string;
  userId: string;
  mfaEnabled: boolean;
  expiresAt: number;
  permissions: readonly Permission[];
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used inside AdminProvider');
  return ctx;
}

export function AdminProvider({ basePath, principal, children }: { basePath: string; principal: ConsolePrincipal; children: ReactNode }) {
  const sessionExpiresAt = principal.expiresAt;
  const router = useRouter();
  const dirty = useRef(new Set<string>());
  const [pending, setPending] = useState<string | null>(null);
  const [sessionExpired, setExpired] = useState(false);

  const href = useCallback((path = '') => `${basePath}${path && !path.startsWith('/') ? '/' : ''}${path}`, [basePath]);
  const setDirty = useCallback((key: string, value: boolean) => {
    if (value) dirty.current.add(key);
    else dirty.current.delete(key);
  }, []);
  const isDirty = useCallback(() => dirty.current.size > 0, []);
  const navigate = useCallback((target: string) => {
    if (dirty.current.size > 0) setPending(target);
    else router.push(target);
  }, [router]);

  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current.size === 0) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, []);

  const can = useCallback((permission: Permission) => principal.permissions.includes(permission), [principal]);
  const value = useMemo<AdminContextValue>(() => ({
    basePath, href, sessionExpiresAt, setDirty, isDirty, navigate, sessionExpired, setSessionExpired: () => setExpired(true), principal, can,
  }), [basePath, href, sessionExpiresAt, setDirty, isDirty, navigate, sessionExpired, principal, can]);

  return (
    <AdminContext.Provider value={value}>
      {children}
      <ConfirmDialog
        open={pending !== null}
        title="Discard unsaved changes?"
        message="You have changes that have not been saved. If you leave this screen now, they will be lost."
        confirmLabel="Discard and leave"
        onCancel={() => setPending(null)}
        onConfirm={() => {
          const target = pending!;
          dirty.current.clear();
          setPending(null);
          router.push(target);
        }}
      />
    </AdminContext.Provider>
  );
}

/** Marks the current screen as having unsaved changes while `dirty` is true. */
export function useUnsavedChanges(key: string, dirty: boolean) {
  const { setDirty } = useAdmin();
  useEffect(() => {
    setDirty(key, dirty);
    return () => setDirty(key, false);
  }, [key, dirty, setDirty]);
}
