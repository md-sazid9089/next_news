'use client';

import { Clock, ExternalLink, LogOut, Menu, Plus, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { setAdminApiBase } from '../../data/service';
import { Button, ButtonLink, Modal, ToastProvider } from '../ui';
import { ROLE_LABELS } from '@/staff/rbac';
import { AdminProvider, useAdmin, type ConsolePrincipal } from './AdminContext';
import { AdminLink } from './AdminLink';
import { NAV_GROUPS, activeNav, navPermission } from './nav';
import styles from './shell.module.css';
import { brand } from '@/config/brand';

export function AdminShell({ basePath, principal, children }: { basePath: string; principal: ConsolePrincipal; children: ReactNode }) {
  // Set during render so it is in place before any screen's data effect runs.
  setAdminApiBase(basePath);
  return (
    <AdminProvider basePath={basePath} principal={principal}>
      <ToastProvider>
        <ShellFrame>{children}</ShellFrame>
      </ToastProvider>
    </AdminProvider>
  );
}

function ShellFrame({ children }: { children: ReactNode }) {
  const { basePath, principal, can } = useAdmin();
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => can(navPermission(i)) && (!i.staffOnly || principal.kind === 'staff')) })).filter((g) => g.items.length > 0);
  const initials = principal.kind === 'staff' ? principal.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() : 'SA';
  const pathname = usePathname();
  const relative = pathname.slice(basePath.length) || '/';
  const current = activeNav(relative);
  const [open, setOpen] = useState(false);

  const [prevPath, setPrevPath] = useState(pathname);
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className={styles.shell}>
      <a href="#admin-main" className={styles.skip}>Skip to content</a>
      <aside className={`${styles.sidebar} ${open ? styles.sidebarOpen : ''}`} id="admin-sidebar" aria-label="Admin navigation">
        <div className={styles.brand}>
          <AdminLink to="/dashboard" className={styles.wordmark}>
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand asset with fixed intrinsic size. */}
            <img className={styles.logo} src={brand.logo.wordmarkLight} alt="The Next News" width={1200} height={235} />
          </AdminLink>
          <span className={styles.brandSub}>Newsroom Console</span>
          <button type="button" className={styles.closeNav} onClick={() => setOpen(false)} aria-label="Close navigation">
            <X size={18} aria-hidden />
          </button>
        </div>
        <nav className={styles.nav}>
          {groups.map((group) => (
            <div key={group.label} className={styles.navGroup}>
              <p className={styles.navLabel}>{group.label}</p>
              <ul>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = current?.path === item.path;
                  return (
                    <li key={item.path}>
                      <AdminLink to={item.path} className={`${styles.navLink} ${active ? styles.navActive : ''}`} aria-current={active ? 'page' : undefined}>
                        <Icon size={17} aria-hidden />
                        <span>{item.label}</span>
                      </AdminLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className={styles.account}>
          <span className={styles.avatar} aria-hidden>{initials}</span>
          <span className={styles.accountText} data-testid="console-identity">
            <strong>{principal.kind === 'staff' ? principal.name : 'Super Admin'}</strong>
            <span>{principal.kind === 'staff' ? ROLE_LABELS[principal.role] : 'Shared-key session'}</span>
          </span>
        </div>
      </aside>
      {open && <div className={styles.scrim} onClick={() => setOpen(false)} aria-hidden />}

      <div className={styles.main}>
        <header className={styles.topbar}>
          <button type="button" className={styles.menuButton} onClick={() => setOpen(true)} aria-label="Open navigation" aria-expanded={open} aria-controls="admin-sidebar">
            <Menu size={20} aria-hidden />
          </button>
          <div className={styles.crumbs}>
            <span className={styles.crumbRoot}>Console</span>
            <span aria-hidden>/</span>
            <span className={styles.crumbCurrent}>{current?.label ?? 'Dashboard'}</span>
          </div>
          <div className={styles.topActions}>
            <SessionTimer />
            <ButtonLink href="/" external variant="ghost" size="sm" icon={<ExternalLink size={15} aria-hidden />} className={styles.hideSm}>View site</ButtonLink>
            <NewArticleButton />
            <SignOutButton />
          </div>
        </header>
        <SessionWarning />
        <main id="admin-main" className={styles.content} tabIndex={-1}>
          {children}
        </main>
      </div>
      <SessionExpiredDialog />
    </div>
  );
}

function NewArticleButton() {
  const { href, navigate, can } = useAdmin();
  if (!can('article.write-own')) return null;
  return (
    <Button variant="primary" size="sm" icon={<Plus size={15} aria-hidden />} onClick={() => navigate(href('/articles/new'))} className={styles.hideXs}>
      New article
    </Button>
  );
}

function SignOutButton() {
  const { href, isDirty } = useAdmin();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const signOut = async () => {
    setBusy(true);
    try {
      await fetch(href('/api/auth/logout'), { method: 'POST', credentials: 'same-origin' });
    } finally {
      Object.keys(window.sessionStorage).filter((k) => k.startsWith('tnn-draft:')).forEach((k) => window.sessionStorage.removeItem(k));
      window.location.replace(`${href()}?reason=signed-out`);
    }
  };
  return (
    <>
      <Button variant="ghost" size="sm" icon={<LogOut size={15} aria-hidden />} onClick={() => setConfirm(true)} iconOnly>
        Sign out
      </Button>
      <Modal
        open={confirm}
        title="Sign out of the console?"
        onClose={() => setConfirm(false)}
        dismissable={!busy}
        footer={
          <>
            <Button onClick={() => setConfirm(false)} disabled={busy}>Stay signed in</Button>
            <Button variant="primary" onClick={signOut} busy={busy} data-autofocus>Sign out</Button>
          </>
        }
      >
        <p style={{ margin: 0, color: 'var(--a-text-2)' }}>
          {isDirty() ? 'You have unsaved changes on this screen. They will be lost when you sign out.' : 'Your session will end on this device. You will need the Staff Access Key and your sign-in details again.'}
        </p>
      </Modal>
    </>
  );
}

function useNow(interval = 15_000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), interval);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [interval]);
  return now;
}

function SessionTimer() {
  const { sessionExpiresAt } = useAdmin();
  const now = useNow();
  if (now === null) return null;
  const minutes = Math.max(0, Math.round((sessionExpiresAt - now) / 60_000));
  const label = minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
  return (
    <span className={`${styles.timer} ${minutes <= 10 ? styles.timerLow : ''}`} title="Time until your session expires" data-testid="session-timer">
      <Clock size={14} aria-hidden />
      <span className="sr-only">Session expires in </span>
      {label}
    </span>
  );
}

/** Polls the server session; shows a warning near expiry and a blocking dialog once it lapses. */
function SessionWarning() {
  const { sessionExpiresAt, href, setSessionExpired, sessionExpired } = useAdmin();
  const now = useNow(30_000);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      // A tab in the background asks nothing: each question keeps the database awake. It asks as soon as it is seen again.
      if (document.hidden) return;
      try {
        const res = await fetch(href('/api/auth/session'), { credentials: 'same-origin', cache: 'no-store' });
        if (!cancelled && res.status === 401) setSessionExpired();
      } catch {
        /* Network blips are not treated as expiry. */
      }
    };
    const t = setInterval(check, 60_000);
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      cancelled = true;
      clearInterval(t);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [href, setSessionExpired]);

  useEffect(() => {
    if (now !== null && now >= sessionExpiresAt) setSessionExpired();
  }, [now, sessionExpiresAt, setSessionExpired]);

  if (now === null || sessionExpired) return null;
  const remaining = sessionExpiresAt - now;
  if (remaining > 5 * 60_000) return null;
  return (
    <div className={styles.sessionBanner} role="status">
      Your session expires in {Math.max(1, Math.round(remaining / 60_000))} min. Save your work; unsaved article changes are also kept in this tab until you sign in again.
    </div>
  );
}

function SessionExpiredDialog() {
  const { sessionExpired, href } = useAdmin();
  return (
    <Modal
      open={sessionExpired}
      title="Your session has expired"
      onClose={() => {}}
      dismissable={false}
      footer={<Button variant="primary" onClick={() => window.location.replace(`${href()}?reason=expired&next=${encodeURIComponent(window.location.pathname + window.location.search)}`)} data-autofocus>Sign in again</Button>}
    >
      <p style={{ margin: 0, color: 'var(--a-text-2)' }}>
        Console sessions end 48 hours after sign-in, or when signed out elsewhere. Unsaved article changes are kept in this tab; after you sign in again you will return to this page and can restore them.
      </p>
    </Modal>
  );
}
