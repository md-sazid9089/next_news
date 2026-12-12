'use client';

import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, ErrorState, LoadingRows, PageHeader, Select, Stat, TextInput, ui } from '../../components/ui';
import { formatDateTime, relativeTime } from '../../utils';
import s from '../screens.module.css';
import { describeError, useStaffCall } from './useStaffCall';

interface SecurityEvent {
  id: string;
  at: string;
  type: string;
  outcome: 'success' | 'failure' | 'info';
  actor: string | null;
  target: string | null;
  ip_masked: string;
  agent: string;
  metadata: Record<string, unknown>;
}

const TONE = { success: 'green', failure: 'red', info: 'gray' } as const;
const GROUPS = ['all', 'gate', 'signin', 'mfa', 'session', 'password', 'invite', 'staff', 'key', 'email', 'owner', 'access'] as const;

function describe(event: SecurityEvent): string {
  const m = event.metadata;
  return Object.entries(m)
    .filter(([, v]) => v !== null && v !== '')
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(' · ');
}

export function AuditScreen({ policy }: { policy: { sessionHours: number; idleMinutes: number; freshMinutes: number } }) {
  const { request } = useStaffCall();
  const [events, setEvents] = useState<SecurityEvent[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('all');
  const [search, setSearch] = useState('');
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback(async () => {
    setError(null);
    const res = await request('/api/staff/events');
    if (res.status !== 200) setError(new Error(describeError(res.data)));
    else {
      setEvents((res.data.events as SecurityEvent[]) ?? []);
      setLoadedAt(Date.now());
    }
  }, [request]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (events ?? []).filter((e) => (group === 'all' || e.type.startsWith(`${group}.`)) && (!needle || `${e.type} ${e.actor ?? ''} ${e.target ?? ''} ${describe(e)}`.toLowerCase().includes(needle)));
  }, [events, group, search]);

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!events) return <LoadingRows label="Loading security events" />;
  const day = loadedAt - 86_400_000;
  const recent = events.filter((e) => Date.parse(e.at) > day);

  return (
    <>
      <PageHeader eyebrow="System" title="Security & Audit" description="Every sign-in, account change, key change and recovery action. The log is append-only and kept for at least a year." actions={<Button icon={<RefreshCw size={15} aria-hidden />} onClick={load}>Refresh</Button>} />
      <div className={s.stack}>
        <div className={s.statGrid} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
          <Stat label="Sign-ins (24 h)" value={recent.filter((e) => e.type === 'signin.success').length} />
          <Stat label="Failed attempts (24 h)" value={recent.filter((e) => e.outcome === 'failure').length} />
          <Stat label="Session lifetime" value={`${policy.sessionHours} h`} meta={`Idle timeout ${policy.idleMinutes} min`} />
          <Stat label="Re-authentication" value={`${policy.freshMinutes} min`} meta="For sensitive changes" />
        </div>
        <Card flush>
          <div className={ui.toolbar}>
            <Select aria-label="Event type" value={group} onChange={(e) => setGroup(e.target.value as (typeof GROUPS)[number])}>{GROUPS.map((g) => <option key={g} value={g}>{g === 'all' ? 'All events' : g}</option>)}</Select>
            <TextInput aria-label="Search events" placeholder="Search events" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead><tr><th>When</th><th>Event</th><th>Actor</th><th>Account</th><th>Details</th><th>Client</th></tr></thead>
              <tbody>
                {filtered.map((e) => (
                  <tr key={e.id}>
                    <td title={formatDateTime(e.at)}>{relativeTime(e.at)}</td>
                    <td><Badge tone={TONE[e.outcome]}>{e.type}</Badge></td>
                    <td>{e.actor ?? '—'}</td>
                    <td>{e.target ?? '—'}</td>
                    <td className={s.muted}>{describe(e)}</td>
                    <td className={s.muted}>{e.agent}{e.ip_masked ? ` · ${e.ip_masked}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
