'use client';

import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Calendar } from '@/components/calendar/Calendar';
import { dayDate, formatLongDate, formatTime } from '@/lib/edition';
import type { ArchiveDay } from '@/cms/desk';
import { Badge, Button, ButtonLink, Card, EmptyState, ErrorState, LoadingRows, Modal, Notice, PageHeader, TextInput } from '../components/ui';
import { LanguageSwitch } from '../components/LanguageSwitch';
import { desk, staffImageSrc } from '../data/service';
import { useAsync } from '../hooks/useAsync';
import type { Lang } from '../types';
import d from './desk.module.css';

const count = (n: number) => (n ? `${n} ${n === 1 ? 'story' : 'stories'}` : 'no stories');

/** What the public archive shows, day by day. It is built from the published stories, so there is nothing to maintain. */
export function ArchiveScreen() {
  const [lang, setLang] = useState<Lang>('en');
  const [date, setDate] = useState<string>();
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState<ArchiveDay['stories'][number] | null>(null);
  const data = useAsync(() => desk<ArchiveDay>('listArchive', lang, date), [lang, date]);
  const day = data.data;
  const rows = (day?.stories ?? []).filter((x) => x.headline.toLowerCase().includes(filter.trim().toLowerCase()));
  const first = day ? Object.keys(day.days).sort()[0] ?? day.today : '';
  const reader = (href: string) => `${lang === 'bn' ? '/bn' : ''}${href}`;
  return (
    <>
      <PageHeader eyebrow="Content" title="Archive" description="Published articles appear here automatically. Dates use Asia/Dhaka."
        actions={<><LanguageSwitch value={lang} onChange={setLang} /><Badge tone="green" plain>Automatic</Badge></>} />
      {data.error ? <ErrorState error={data.error} onRetry={data.reload} /> : !day ? <LoadingRows rows={6} /> : (
        <div className={d.archive}>
          <div className={d.stack}>
            <Card>
              <Calendar key={`${lang}-${date ?? ''}`} locale="en" days={day.days} first={first} today={day.today} selected={day.date} counts describe={count} onPick={(x) => { setDate(x); setFilter(''); }} />
              <div className={d.line} style={{ marginTop: 12 }}><Button onClick={() => { setDate(day.today); setFilter(''); }}>Today</Button><span className={d.sub}>Counts by language</span></div>
            </Card>
            <Notice><strong>No manual indexing.</strong> Change a story in the Article Editor. Publishing adds it here, withdrawal removes it. Corrections keep the original publication date.</Notice>
          </div>
          <Card>
            <div className={d.line}><h2 className={d.title}>{formatLongDate(dayDate(day.date))}</h2><span className={d.pair}><Badge tone="blue" plain>{count(day.stories.length)}</Badge><a href={reader(`/archive/${day.date}`)} target="_blank" rel="noreferrer">Reader view <ExternalLink size={13} aria-hidden /></a></span></div>
            <TextInput type="search" placeholder="Filter this day" aria-label="Filter this day" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ marginTop: 14 }} />
            <div className={d.entries} aria-busy={data.loading}>
              {rows.map((x) => (
                <div key={x.id} className={d.item} data-testid="archive-row">
                  <img src={staffImageSrc(x.image)} alt="" loading="lazy" />
                  <div className={d.grow}><span className={d.sub}>{formatTime(x.publishedAt)} · {x.section}</span><b className={d.story} lang={lang}>{x.headline}</b></div>
                  <Button size="sm" onClick={() => setOpen(x)}>View</Button>
                </div>
              ))}
              {!rows.length && <EmptyState title={day.stories.length ? 'No matching headlines' : 'No stories on this date'} text={day.stories.length ? 'Try another keyword.' : 'Choose a date with a count in the calendar.'} />}
            </div>
          </Card>
        </div>
      )}
      <Modal open={open !== null} title={open?.section ?? ''} onClose={() => setOpen(null)} footer={open && <ButtonLink href={reader(open.href)} external>Open on the site</ButtonLink>}>
        {open && <div lang={lang}><img src={staffImageSrc(open.image)} alt="" className={d.photo} /><h2 className={d.title}>{open.headline}</h2><p style={{ margin: '10px 0' }}>{open.summary}</p><p className={d.sub} lang="en">Published. Changes belong in the Article Editor.</p></div>}
      </Modal>
    </>
  );
}
