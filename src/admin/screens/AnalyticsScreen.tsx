'use client';

import { useState } from 'react';
import { AdminLink } from '../components/shell/AdminLink';
import { Card, EmptyState, ErrorState, LoadingRows, Notice, PageHeader, Stat, Tabs, ui } from '../components/ui';
import { adminService } from '../data/service';
import { useAsync } from '../hooks/useAsync';
import { formatCompact, formatDate, formatNumber } from '../utils';
import an from './analytics.module.css';
import s from './screens.module.css';

const RANGES = [{ id: '7', label: 'Last 7 days' }, { id: '30', label: 'Last 30 days' }, { id: '90', label: 'Last 90 days' }] as const;

function duration(sec: number) {
  return `${Math.floor(sec / 60)}m ${String(Math.round(sec % 60)).padStart(2, '0')}s`;
}

export function AnalyticsScreen() {
  const [range, setRange] = useState<'7' | '30' | '90'>('30');
  const data = useAsync(() => adminService.getAnalytics(Number(range)), [range]);
  const d = data.data;
  const max = d ? Math.max(1, ...d.daily.map((x) => x.views)) : 1;

  return (
    <>
      <PageHeader eyebrow="Insights" title="Analytics" description="Audience and content performance across both editions." actions={<Tabs idPrefix="range" label="Date range" value={range} onChange={setRange} items={RANGES.map((r) => ({ id: r.id, label: r.label }))} />} />
      <div className={s.stack} id="range-panel" role="tabpanel" aria-labelledby={`range-tab-${range}`}>
        {d && <Notice tone="info">{d.trackingSince ? `Anonymous first-party statistics, recorded since ${formatDate(d.trackingSince)}. Days are Bangladesh time; bots, staff consoles and previews are excluded.` : 'No reader traffic has been recorded yet. Figures appear here as readers visit the site.'}</Notice>}
        {data.error ? <Card><ErrorState error={data.error} onRetry={data.reload} title="Analytics could not load" /></Card> : data.loading || !d ? <Card><LoadingRows rows={6} label="Loading analytics" /></Card> : d.pageViews === 0 ? (
          <Card><EmptyState title="No traffic recorded for this period" /></Card>
        ) : (
          <>
            <div className={s.statGrid} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              <Stat label="Page views" value={formatCompact(d.pageViews)} meta={formatNumber(d.pageViews)} />
              <Stat label="Unique visitors" value={formatCompact(d.uniqueVisitors)} meta={`${(d.pageViews / Math.max(1, d.uniqueVisitors)).toFixed(1)} views per visitor (estimated)`} />
              <Stat label="Sessions" value={formatCompact(d.sessions)} meta={`${(d.pageViews / Math.max(1, d.sessions)).toFixed(1)} pages per session`} />
              <Stat label="Avg. engaged time" value={duration(d.avgEngagedSeconds)} meta="Per session" />
              <Stat label="Bounce rate" value={`${Math.round(d.bounceRate * 100)}%`} />
            </div>
            <Card title="Daily traffic" subtitle={`${formatDate(d.daily[0]?.date)} – ${formatDate(d.daily.at(-1)?.date)}`} id="an-daily">
              <div className={an.chart} role="img" aria-label={`Daily page views over ${d.rangeDays} days, peaking at ${formatNumber(max)}`}>
                {d.daily.map((x) => (
                  <div key={x.date} className={an.col} title={`${formatDate(x.date)}: ${formatNumber(x.views)} views, ${formatNumber(x.visitors)} visitors`}>
                    <span className={an.bar} style={{ height: `${(x.views / max) * 100}%` }} />
                    <span className={an.barVisitors} style={{ height: `${(x.visitors / max) * 100}%` }} />
                  </div>
                ))}
              </div>
              <div className={an.legend}><span><i className={an.dotViews} /> Page views</span><span><i className={an.dotVisitors} /> Visitors</span></div>
            </Card>
            <div className={an.split}>
              <Card title="Popular articles" flush id="an-popular">
                <div className={ui.tableWrap}>
                  <table className={`${ui.table} ${ui.stackTable}`}>
                    <thead><tr><th scope="col">#</th><th scope="col">Article</th><th scope="col">Views</th><th scope="col">Engaged</th></tr></thead>
                    <tbody>
                      {d.popular.map((p, i) => (
                        <tr key={p.articleId}>
                          <td data-label="Rank">{i + 1}</td>
                          <td data-label="Article"><AdminLink to={`/articles/${p.articleId}`} className={s.headline}>{p.headline}</AdminLink><div className={s.sub}>{p.category}</div></td>
                          <td data-label="Views" className={s.nowrap}>{formatNumber(p.views)}</td>
                          <td data-label="Engaged" className={s.nowrap}>{duration(p.engagedSeconds)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
              <div className={s.stack}>
                <Card title="Section performance" id="an-sections">
                  <ul className={an.bars}>
                    {d.sections.map((x) => (
                      <li key={x.category}>
                        <span className={an.barLabel}>{x.name}</span>
                        <span className={an.track}><span style={{ width: `${Math.round(x.share * 100)}%` }} /></span>
                        <span className={an.barValue}>{formatCompact(x.views)}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
                <Card title="Engagement mix" id="an-mix">
                  <dl className={an.mix}>
                    <dt>English edition</dt><dd>{Math.round(d.languages.en * 100)}%</dd>
                    <dt>Bangla edition</dt><dd>{Math.round(d.languages.bn * 100)}%</dd>
                    <dt>Mobile</dt><dd>{Math.round(d.devices.mobile * 100)}%</dd>
                    <dt>Desktop</dt><dd>{Math.round(d.devices.desktop * 100)}%</dd>
                    <dt>Tablet</dt><dd>{Math.round(d.devices.tablet * 100)}%</dd>
                    {d.referrers.map((r) => <span key={r.source} style={{ display: 'contents' }}><dt>{r.source}</dt><dd>{Math.round(r.share * 100)}%</dd></span>)}
                  </dl>
                </Card>
                {d.referrerHosts.length > 0 && (
                  <Card title="Referring sites" id="an-referrers">
                    <dl className={an.mix}>
                      {d.referrerHosts.map((r) => <span key={r.host} style={{ display: 'contents' }}><dt>{r.host}</dt><dd>{formatNumber(r.views)}</dd></span>)}
                    </dl>
                  </Card>
                )}
              </div>
            </div>
            <Card title="Advertisements" flush id="an-ads">
              {d.ads.length === 0 ? <EmptyState title="No ad impressions in this period" /> : (
                <div className={ui.tableWrap}>
                  <table className={`${ui.table} ${ui.stackTable}`}>
                    <thead><tr><th scope="col">Campaign</th><th scope="col">Impressions</th><th scope="col">Clicks</th><th scope="col">CTR</th></tr></thead>
                    <tbody>
                      {d.ads.map((a) => (
                        <tr key={a.campaignId}>
                          <td data-label="Campaign">{a.name}</td>
                          <td data-label="Impressions" className={s.nowrap}>{formatNumber(a.impressions)}</td>
                          <td data-label="Clicks" className={s.nowrap}>{formatNumber(a.clicks)}</td>
                          <td data-label="CTR" className={s.nowrap}>{(a.ctr * 100).toFixed(2)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </>
  );
}
