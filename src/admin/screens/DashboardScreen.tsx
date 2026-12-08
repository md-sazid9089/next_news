'use client';

import { AlertTriangle, CalendarClock, CheckCircle2, FilePenLine, FileText, Images, Languages, LayoutTemplate, ListChecks, Newspaper, Plus, Send } from 'lucide-react';
import { useAdmin } from '../components/shell/AdminContext';
import { AdminLink } from '../components/shell/AdminLink';
import { Badge, ButtonLink, Card, EmptyState, ErrorState, LoadingRows, Skeleton, Stat } from '../components/ui';
import { adminService } from '../data/service';
import { useAsync } from '../hooks/useAsync';
import type { ActivityEntry } from '../types';
import { formatDateTime, formatNumber, headlineOf, relativeTime } from '../utils';
import { ACTION_TONE, categoryName } from './lookups';
import s from './screens.module.css';


function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: 'numeric', hour12: false }).format(new Date()));
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

export function ActivityList({ items }: { items: ActivityEntry[] }) {
  if (!items.length) return <EmptyState title="No activity yet" text="Edits, publications and settings changes will appear here." />;
  return (
    <ul className={s.list}>
      {items.map((a) => (
        <li key={a.id} className={s.listItem}>
          <span className={s.dot} aria-hidden />
          <div className={s.listMain}>
            <p className={s.listTitle}>
              {a.targetId ? <AdminLink to={`/articles/${a.targetId}`} lang={a.lang}>{a.target}</AdminLink> : a.target}
            </p>
            <p className={s.listMeta}>
              <Badge tone={ACTION_TONE[a.action]} plain>{a.action}</Badge>
              {a.lang && <span>{a.lang === 'bn' ? 'Bangla' : 'English'}</span>}
              <span>{a.detail}</span>
              <time dateTime={a.at} title={formatDateTime(a.at)}>{relativeTime(a.at)}</time>
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function DashboardScreen() {
  const { href } = useAdmin();
  const { data, error, loading, reload } = useAsync(() => adminService.getDashboard(), []);

  if (error) return <Card><ErrorState error={error} onRetry={reload} title="Dashboard could not load" /></Card>;

  const max = data ? Math.max(1, ...data.publishing.map((d) => Math.max(d.en, d.bn))) : 1;

  return (
    <div className={s.stack}>
      <section className={s.welcome} aria-label="Welcome">
        <div>
          <h1>{data ? `${greeting()}, Super Admin` : 'Newsroom dashboard'}</h1>
          <p>
            {data
              ? `${data.totals.attention} item${data.totals.attention === 1 ? '' : 's'} need attention · ${data.totals.scheduled} scheduled · ${data.totals.ready} ready to publish`
              : 'Loading today’s newsroom overview…'}
          </p>
        </div>
        <div className={s.welcomeActions}>
          <ButtonLink href={href('/articles/new')} icon={<Plus size={15} aria-hidden />}>New article</ButtonLink>
          <ButtonLink href={href('/queue')} icon={<ListChecks size={15} aria-hidden />}>Publishing queue</ButtonLink>
        </div>
      </section>

      <div className={s.statGrid} aria-busy={loading}>
        {loading || !data ? (
          Array.from({ length: 6 }, (_, i) => <div key={i} className="card" style={{ padding: 18, background: '#fff', border: '1px solid var(--a-border)', borderRadius: 10 }}><Skeleton width="50%" /><div style={{ height: 10 }} /><Skeleton width="40%" height={26} /></div>)
        ) : (
          <>
            <Stat label="Total articles" value={formatNumber(data.totals.all)} meta="Across both languages" icon={<Newspaper size={15} />} />
            <Stat label="Published" value={formatNumber(data.totals.published)} meta={`EN ${data.languages.en.published} · BN ${data.languages.bn.published}`} icon={<CheckCircle2 size={15} />} />
            <Stat label="Drafts" value={formatNumber(data.totals.drafts)} meta="Language versions in draft" icon={<FilePenLine size={15} />} />
            <Stat label="Ready" value={formatNumber(data.totals.ready)} meta="Awaiting publication" icon={<Send size={15} />} />
            <Stat label="Scheduled" value={formatNumber(data.totals.scheduled)} meta="Queued to go live" icon={<CalendarClock size={15} />} />
            <Stat label="Needs attention" value={formatNumber(data.totals.attention)} meta={<AdminLink to="/articles?status=attention">Review issues</AdminLink>} icon={<AlertTriangle size={15} />} />
          </>
        )}
      </div>

      <div className={s.twoCol}>
        <div className={s.stack}>
          <Card title="Publishing activity" subtitle="Language versions published per day, last 7 days" id="publishing-stats">
            {loading || !data ? <Skeleton height={180} /> : (
              <>
                <div className={s.bars} role="img" aria-label={`Publications per day: ${data.publishing.map((d) => `${d.date} English ${d.en}, Bangla ${d.bn}`).join('; ')}`}>
                  {data.publishing.map((d) => (
                    <div key={d.date} className={s.barCol}>
                      <div className={s.barPair}>
                        <span className={s.bar} style={{ height: `${(d.en / max) * 100}%` }} title={`English: ${d.en}`} />
                        <span className={`${s.bar} ${s.barBn}`} style={{ height: `${(d.bn / max) * 100}%` }} title={`Bangla: ${d.bn}`} />
                      </div>
                      <span className={s.barLabel}>{new Date(d.date).toLocaleDateString('en-GB', { weekday: 'short' })}</span>
                    </div>
                  ))}
                </div>
                <div className={s.legend} style={{ marginTop: 12 }}>
                  <span><i /> English</span>
                  <span><i className={s.bn} /> Bangla</span>
                </div>
              </>
            )}
          </Card>

          <Card title="Needs attention" subtitle="Missing images, alt text, translations, SEO or missed schedules" flush id="attention"
            actions={<ButtonLink href={href('/articles?status=attention')} size="sm" variant="ghost">View all</ButtonLink>}>
            {loading || !data ? <LoadingRows rows={4} /> : data.attention.length === 0 ? (
              <EmptyState title="Nothing needs attention" text="Every article has an image, alt text, SEO metadata and valid schedule." icon={<CheckCircle2 size={22} />} />
            ) : (
              <ul className={s.list}>
                {data.attention.map(({ article, issues }) => (
                  <li key={article.id} className={s.listItem}>
                    <AlertTriangle size={16} color="var(--a-amber)" style={{ marginTop: 2, flexShrink: 0 }} aria-hidden />
                    <div className={s.listMain}>
                      <p className={s.listTitle}><AdminLink to={`/articles/${article.id}`}>{headlineOf(article)}</AdminLink></p>
                      <div className={s.chips}>{issues.map((i) => <Badge key={i.code + (i.lang ?? '')} tone={i.code === 'schedule-passed' ? 'red' : 'amber'} plain>{i.label}</Badge>)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className={s.stack}>
          <Card title="Quick actions" id="quick-actions">
            <div className={s.quick}>
              <AdminLink to="/articles/new" className={s.quickLink}><Plus size={16} aria-hidden /> Write article</AdminLink>
              <AdminLink to="/homepage" className={s.quickLink}><LayoutTemplate size={16} aria-hidden /> Arrange homepage</AdminLink>
              <AdminLink to="/languages" className={s.quickLink}><Languages size={16} aria-hidden /> Translations</AdminLink>
              <AdminLink to="/media" className={s.quickLink}><Images size={16} aria-hidden /> Upload media</AdminLink>
              <AdminLink to="/queue" className={s.quickLink}><ListChecks size={16} aria-hidden /> Review queue</AdminLink>
              <AdminLink to="/settings" className={s.quickLink}><FileText size={16} aria-hidden /> SEO settings</AdminLink>
            </div>
          </Card>

          <Card title="Scheduled next" flush id="scheduled">
            {loading || !data ? <LoadingRows rows={2} /> : data.upcoming.length === 0 ? <EmptyState title="Nothing scheduled" /> : (
              <ul className={s.list}>
                {data.upcoming.map((a) => {
                  const slots = (['en', 'bn'] as const).filter((l) => a.versions[l]?.status === 'scheduled');
                  return (
                    <li key={a.id} className={s.listItem}>
                      <CalendarClock size={16} color="var(--a-blue)" style={{ marginTop: 2, flexShrink: 0 }} aria-hidden />
                      <div className={s.listMain}>
                        <p className={s.listTitle}><AdminLink to={`/articles/${a.id}`}>{headlineOf(a)}</AdminLink></p>
                        <p className={s.listMeta}>
                          <span>{categoryName(a.category)}</span>
                          {slots.map((l) => <span key={l}>{l.toUpperCase()} {formatDateTime(a.versions[l]!.scheduledFor)}</span>)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card title="Recent activity" flush id="recent-activity" actions={<ButtonLink href={href('/security')} size="sm" variant="ghost">Audit log</ButtonLink>}>
            {loading || !data ? <LoadingRows rows={5} /> : <ActivityList items={data.activity} />}
          </Card>
        </div>
      </div>
    </div>
  );
}
