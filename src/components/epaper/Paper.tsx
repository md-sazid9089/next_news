import Image from 'next/image';
import type { KeyboardEvent } from 'react';
import { SmartImage } from '@/components/common/SmartImage';
import { PAGE_NAMES } from '@/epaper/pages';
import { blockLines, bodyColumns } from '@/epaper/lines';
import type { PageLayout, PaperStory, TextBlock } from '@/epaper/types';
import type { Locale } from '@/i18n/config';
import { localizeDigits } from '@/i18n/format';
import { dayDate, formatDate, formatLongDate } from '@/lib/edition';
import s from './Paper.module.css';

/** Page units (1000 across) as a share of the page's own width, so a page looks the same at every size. */
const u = (n: number) => `${Math.round(n * 100) / 1000}cqw`;
const lineStyle = (b: { size: number; lh: number }) => ({ fontSize: u(b.size), lineHeight: u(b.lh) });

type Story = Omit<PaperStory, 'paragraphs' | 'href' | 'section'> & { paragraphs?: string[] };

interface Props {
  page: PageLayout;
  index: number;
  date: string;
  lang: Locale;
  stories: Record<string, Story>;
  /** Width the page is shown at, for choosing picture sizes. */
  shown: number;
  onStory?: (id: string) => void;
  selected?: string;
  /** Newsroom pictures come through the staff route. */
  imageSrc?: (src: string) => string;
  eager?: boolean;
}

export const pageNumber = (i: number, lang: Locale) => (lang === 'bn' ? `পৃষ্ঠা ${localizeDigits(i + 1, 'bn')}` : `Page ${i + 1}`);

function Lines({ text, block, className }: { text: string; block: TextBlock; className: string | undefined }) {
  return (
    <div className={className} style={{ left: u(block.x), top: u(block.y), width: u(block.w), ...lineStyle(block) }}>
      {blockLines(text, block).map((line, i) => <span key={i} className={s.line} style={{ height: u(block.lh) }}>{line} </span>)}
    </div>
  );
}

/** One newspaper page, drawn from the saved layout. Without story text (thumbnails) the columns are shown as grey lines. */
export function Paper({ page, index, date, lang, stories, shown, onStory, selected, imageSrc, eager }: Props) {
  const bn = lang === 'bn';
  const full = formatDate(dayDate(date).toISOString(), lang);
  return (
    <div className={`${s.page} ${bn ? s.bn : s.en}`} lang={lang} aria-hidden={onStory ? undefined : true}>
      {index === 0 ? (
        <div className={s.masthead}>
          <Image src="/branding/tnn-logo-dark.png" alt="The Next News" width={1200} height={236} sizes={`${Math.round(shown * 0.56)}px`} />
          <div className={s.dateline}><span>{formatLongDate(dayDate(date), lang)}</span><span>{bn ? 'ডিজিটাল সংস্করণ' : 'Digital edition'}</span><span>{bn ? '৮ পৃষ্ঠা' : '8 pages'}</span></div>
        </div>
      ) : (
        <div className={s.running}><span>{full}</span><b>{PAGE_NAMES[lang][index]}</b><span>{pageNumber(index, lang)}</span></div>
      )}
      {page.stories.map((p) => {
        const story = stories[p.id];
        if (!story) return null;
        const { body } = p;
        const live = onStory && {
          role: 'button', tabIndex: 0, 'aria-label': story.headline, 'aria-pressed': selected === p.id, 'data-story': p.id,
          onClick: () => onStory(p.id),
          onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onStory(p.id); } },
        };
        const columns = story.paragraphs ? bodyColumns(story.paragraphs, body) : null;
        return (
          <div key={p.id}>
            {p.image && story.image && (
              <div className={s.picture} style={{ left: u(p.image.x), top: u(p.image.y), width: u(p.image.w), height: u(p.image.h) }}>
                <SmartImage src={imageSrc ? imageSrc(story.image.src) : story.image.src} alt="" fill loading={eager ? 'eager' : 'lazy'} unoptimized={imageSrc ? true : undefined}
                  sizes={`${Math.max(16, Math.round((p.image.w / 1000) * shown))}px`} style={{ objectFit: 'cover', objectPosition: story.image.position }} />
              </div>
            )}
            <Lines text={story.headline} block={p.headline} className={s.headline} />
            {p.deck && <Lines text={story.excerpt} block={p.deck} className={s.deck} />}
            {body.cols.map((count, c) => {
              const at = { left: u(body.x + c * (body.colW + body.gap)), top: u(body.y), width: u(body.colW) };
              if (!columns) return <div key={c} className={s.greek} style={{ ...at, height: u(count * body.lh), backgroundSize: `100% ${u(body.lh)}` }} />;
              return (
                <div key={c} className={s.column} style={{ ...at, ...lineStyle(body) }}>
                  {columns[c]!.map((l, i) => <span key={i} className={`${s.line} ${l.justify ? s.justify : ''}`} style={{ height: u(body.lh), ...(l.indent ? { textIndent: u(body.size) } : {}) }}>{l.text} </span>)}
                </div>
              );
            })}
            {body.more && columns && <div className={s.more} style={{ left: u(body.more.x), top: u(body.more.y), fontSize: u(body.size * 0.92), lineHeight: u(body.lh) }}>{bn ? 'পুরো সংবাদ অনলাইনে' : 'Full story online'}</div>}
            {p.ruleLeft && <i className={s.ruleLeft} style={{ left: u(p.x), top: u(p.y), height: u(p.h) }} />}
            {p.ruleTop && <i className={s.ruleTop} style={{ left: u(p.x), top: u(p.y), width: u(p.w) }} />}
            {live && <div {...live} className={s.hit} style={{ left: u(p.x), top: u(p.y), width: u(p.w), height: u(p.h) }} />}
          </div>
        );
      })}
    </div>
  );
}
