'use client';

import { MailPlus, RefreshCw, ShieldCheck, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAdmin } from '../../components/shell/AdminContext';
import { Badge, Button, Card, ErrorState, Field, LoadingRows, Modal, Notice, PageHeader, Select, Switch, TextInput, ui, useToast } from '../../components/ui';
import { formatDateTime, relativeTime } from '../../utils';
import { ROLE_LABELS, ROLES, roleRequiresMfa, type Role } from '@/staff/rbac';
import s from '../screens.module.css';
import { describeError, useStaffCall } from './useStaffCall';

interface StaffMember {
  id: string;
  email: string;
  name: string;
  role: Role;
  department: string;
  status: 'invited' | 'active' | 'suspended' | 'archived';
  mfa_required: boolean;
  mfa_enabled: boolean;
  recovery_left: number;
  last_login_at: string | null;
  sessions: number;
  invite_expires_at: string | null;
}

const STATUS_TONE = { invited: 'blue', active: 'green', suspended: 'amber', archived: 'gray' } as const;

type Dialog =
  | { kind: 'invite' }
  | { kind: 'manage'; member: StaffMember }
  | { kind: 'reason'; member: StaffMember; action: 'suspended' | 'archived' | 'reset-mfa' };

export function StaffScreen() {
  const { principal } = useAdmin();
  const toast = useToast();
  const { call, request, dialog: reauthDialog } = useStaffCall();
  const [data, setData] = useState<{ staff: StaffMember[]; requireMfaAll: boolean; emailTransport: string } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const res = await request('/api/staff/staff');
    if (res.status !== 200) setError(new Error(describeError(res.data)));
    else setData(res.data as unknown as typeof data);
  }, [request]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  /** Runs one staff action; returns true on success. */
  const act = async (action: string, body: Record<string, unknown>, success: string): Promise<boolean> => {
    setBusy(action);
    try {
      const res = await call(`/api/staff/${action}`, body);
      if (res.status !== 200) {
        if (res.data.error !== 'reauth-required') toast(describeError(res.data), 'error');
        return false;
      }
      const emailNote = res.data.emailSent === false ? ' The email could not be sent; check the email settings.' : '';
      toast(success + emailNote, res.data.emailSent === false ? 'info' : 'success');
      void load();
      return true;
    } finally {
      setBusy(null);
    }
  };

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!data) return <LoadingRows label="Loading staff" />;
  const visible = data.staff.filter((m) => showArchived || m.status !== 'archived');

  return (
    <>
      <PageHeader
        eyebrow="System"
        title="Staff"
        description="Invite newsroom staff, assign roles and manage account security. Every change is recorded in the audit log."
        actions={
          <>
            <Button icon={<RefreshCw size={15} aria-hidden />} onClick={load}>Refresh</Button>
            <Button variant="primary" icon={<UserPlus size={15} aria-hidden />} onClick={() => setDialog({ kind: 'invite' })}>Invite staff</Button>
          </>
        }
      />
      <div className={s.stack}>
        {data.emailTransport === 'disabled' && <Notice tone="warning">Email delivery is not configured, so invitations and reset links cannot be sent yet.</Notice>}
        {data.emailTransport === 'test' && <Notice tone="info">Preview environment: emails go to the test mailbox and are never delivered.</Notice>}
        <Card title="Newsroom-wide policy">
          <Switch
            checked={data.requireMfaAll}
            onChange={(next) => void act('set-mfa-policy', { required: next }, next ? 'Two-step verification is now required for all staff.' : 'Journalists may now choose whether to use two-step verification.')}
            label="Require two-step verification for every account (always required for Editors and Super Admins)"
            disabled={busy !== null}
          />
        </Card>
        <Card flush title="Accounts" actions={<label style={{ fontSize: 13 }}><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived</label>}>
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Two-step</th><th>Last sign-in</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {visible.map((m) => (
                  <tr key={m.id} data-testid={`staff-row-${m.email}`}>
                    <td><strong>{m.name}</strong>{m.id === principal.userId && <> <Badge tone="violet">You</Badge></>}<br /><span className={s.muted}>{m.email}{m.department ? ` · ${m.department}` : ''}</span></td>
                    <td>{ROLE_LABELS[m.role]}</td>
                    <td><Badge tone={STATUS_TONE[m.status]}>{m.status}</Badge>{m.status === 'invited' && m.invite_expires_at && <><br /><span className={s.muted}>expires {relativeTime(m.invite_expires_at)}</span></>}</td>
                    <td>{m.mfa_enabled ? <Badge tone="green">On · {m.recovery_left} codes</Badge> : m.mfa_required || data.requireMfaAll ? <Badge tone="amber">Required at sign-in</Badge> : <Badge tone="gray">Off</Badge>}</td>
                    <td title={m.last_login_at ? formatDateTime(m.last_login_at) : undefined}>{m.last_login_at ? relativeTime(m.last_login_at) : '—'}{m.sessions > 0 && <><br /><span className={s.muted}>{m.sessions} active session{m.sessions === 1 ? '' : 's'}</span></>}</td>
                    <td className={ui.rowActions}><Button size="sm" onClick={() => setDialog({ kind: 'manage', member: m })} disabled={m.status === 'archived'}>Manage</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {dialog?.kind === 'invite' && <InviteDialog busy={busy === 'invite'} onClose={() => setDialog(null)} onInvite={async (body) => { if (await act('invite', body, `Invitation sent to ${String(body.email)}.`)) setDialog(null); }} />}
      {dialog?.kind === 'manage' && (
        <ManageDialog
          member={data.staff.find((m) => m.id === dialog.member.id) ?? dialog.member}
          self={dialog.member.id === principal.userId}
          busy={busy}
          onClose={() => setDialog(null)}
          act={act}
          ask={(action) => setDialog({ kind: 'reason', member: dialog.member, action })}
        />
      )}
      {dialog?.kind === 'reason' && (
        <ReasonDialog
          title={dialog.action === 'reset-mfa' ? `Reset two-step verification for ${dialog.member.name}?` : `${dialog.action === 'suspended' ? 'Suspend' : 'Archive'} ${dialog.member.name}?`}
          description={
            dialog.action === 'reset-mfa'
              ? 'Their authenticator and recovery codes stop working and they are signed out. They set up a new authenticator at their next sign-in. Only do this after confirming their identity another way.'
              : dialog.action === 'suspended'
                ? 'They are signed out everywhere and cannot sign in until reactivated.'
                : 'Archiving is permanent: the account can never sign in again. History is kept.'
          }
          busy={busy !== null}
          onClose={() => setDialog(null)}
          onConfirm={async (reason) => {
            const ok = dialog.action === 'reset-mfa'
              ? await act('reset-mfa', { userId: dialog.member.id, reason }, 'Two-step verification reset.')
              : await act('set-status', { userId: dialog.member.id, status: dialog.action, reason }, dialog.action === 'suspended' ? 'Account suspended.' : 'Account archived.');
            if (ok) setDialog(null);
          }}
        />
      )}
      {reauthDialog}
    </>
  );
}

function InviteDialog({ busy, onClose, onInvite }: { busy: boolean; onClose: () => void; onInvite: (body: Record<string, unknown>) => void }) {
  const [form, setForm] = useState({ name: '', email: '', role: 'JOURNALIST' as Role, department: '', mfaRequired: false });
  const mandatory = roleRequiresMfa(form.role);
  return (
    <Modal open title="Invite a staff member" onClose={onClose} dismissable={!busy} footer={<><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="primary" icon={<MailPlus size={15} aria-hidden />} busy={busy} disabled={!form.name.trim() || !form.email.trim()} onClick={() => onInvite(form)}>Send invitation</Button></>}>
      <form style={{ display: 'grid', gap: 12 }} onSubmit={(e) => { e.preventDefault(); onInvite(form); }}>
        <Field label="Full name" required>{(p) => <TextInput {...p} id="invite-name" value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} data-autofocus />}</Field>
        <Field label="Email address" required>{(p) => <TextInput {...p} id="invite-email" type="email" value={form.email} maxLength={254} onChange={(e) => setForm({ ...form, email: e.target.value })} />}</Field>
        <Field label="Role">{(p) => <Select {...p} id="invite-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</Select>}</Field>
        <Field label="Department (optional)">{(p) => <TextInput {...p} id="invite-department" value={form.department} maxLength={80} onChange={(e) => setForm({ ...form, department: e.target.value })} />}</Field>
        <Switch checked={mandatory || form.mfaRequired} disabled={mandatory} onChange={(next) => setForm({ ...form, mfaRequired: next })} label={mandatory ? 'Two-step verification (mandatory for this role)' : 'Require two-step verification'} />
        <Notice tone="info">The invitation link expires in 72 hours. They also need the Staff Access Key: share it with them separately, never in the same message.</Notice>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function ManageDialog({ member, self, busy, onClose, act, ask }: { member: StaffMember; self: boolean; busy: string | null; onClose: () => void; act: (action: string, body: Record<string, unknown>, success: string) => Promise<boolean>; ask: (action: 'suspended' | 'archived' | 'reset-mfa') => void }) {
  const [role, setRole] = useState<Role>(member.role);
  const id = member.id;
  return (
    <Modal open wide title={`${member.name} · ${member.email}`} onClose={onClose} dismissable={busy === null} footer={<Button onClick={onClose}>Close</Button>}>
      <div style={{ display: 'grid', gap: 16 }}>
        {member.status === 'invited' && (
          <Card title="Invitation">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button onClick={() => act('resend-invite', { userId: id }, 'Invitation sent again.')} busy={busy === 'resend-invite'}>Resend invitation</Button>
              <Button variant="danger" onClick={() => act('cancel-invite', { userId: id }, 'Invitation cancelled.').then((ok) => ok && onClose())} busy={busy === 'cancel-invite'}>Cancel invitation</Button>
            </div>
          </Card>
        )}
        <Card title="Role">
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <Field label="Role">{(p) => <Select {...p} id="manage-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</Select>}</Field>
            <Button variant="primary" disabled={role === member.role} busy={busy === 'change-role'} onClick={() => act('change-role', { userId: id, role }, `Role changed to ${ROLE_LABELS[role]}. They were signed out.`)}>Change role</Button>
          </div>
          <p className={s.muted} style={{ margin: '8px 0 0' }}>Changing a role signs the person out so new permissions and any two-step requirement apply at once.</p>
        </Card>
        {member.status !== 'invited' && (
          <Card title="Security">
            <div style={{ display: 'grid', gap: 12 }}>
              <Switch
                checked={member.mfa_required || roleRequiresMfa(member.role)}
                disabled={roleRequiresMfa(member.role) || busy !== null}
                onChange={(next) => void act('set-mfa-required', { userId: id, required: next }, next ? 'Two-step verification required.' : 'Two-step verification is optional for this account.')}
                label="Require two-step verification"
              />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Button icon={<ShieldCheck size={15} aria-hidden />} onClick={() => act('send-reset', { userId: id }, 'Password reset link sent.')} busy={busy === 'send-reset'} disabled={member.status !== 'active'}>Send password reset link</Button>
                <Button onClick={() => act('revoke-sessions', { userId: id }, 'Sessions signed out.')} busy={busy === 'revoke-sessions'} disabled={member.sessions === 0}>Sign out everywhere</Button>
                {!self && member.mfa_enabled && <Button variant="danger" onClick={() => ask('reset-mfa')}>Reset two-step verification</Button>}
              </div>
            </div>
          </Card>
        )}
        {!self && member.status !== 'invited' && (
          <Card title="Account status">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {member.status === 'suspended' ? (
                <Button variant="success" onClick={() => act('set-status', { userId: id, status: 'active' }, 'Account reactivated.')} busy={busy === 'set-status'}>Reactivate</Button>
              ) : (
                <Button variant="danger" onClick={() => ask('suspended')}>Suspend</Button>
              )}
              <Button variant="danger" onClick={() => ask('archived')}>Archive permanently</Button>
            </div>
          </Card>
        )}
      </div>
    </Modal>
  );
}

export function ReasonDialog({ title, description, busy, onClose, onConfirm }: { title: string; description: string; busy: boolean; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <Modal open title={title} onClose={onClose} dismissable={!busy} footer={<><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="danger" busy={busy} disabled={reason.trim().length < 4} onClick={() => onConfirm(reason.trim())}>Confirm</Button></>}>
      <div style={{ display: 'grid', gap: 12 }}>
        <p style={{ margin: 0 }}>{description}</p>
        <Field label="Reason (kept in the audit log)" required>{(p) => <TextInput {...p} id="action-reason" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} data-autofocus />}</Field>
      </div>
    </Modal>
  );
}
