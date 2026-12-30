import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EpaperReader, type ReaderEdition } from '@/components/epaper/EpaperReader';
import { PAGE_NAMES } from '@/epaper/pages';
import { covers, editionData, liveEditions } from '@/epaper/public';
import { isLocale } from '@/i18n/config';
import { isDay, nearestDay } from '@/lib/archive';
import { articleHref } from '@/lib/articles';
import { getContent } from '@/lib/content';
import { dayDate, editionDay, formatDate } from '@/lib/edition';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 300;
export const generateStaticParams = () => [];

interface Props { params: Promise<{ locale: string; slug?: string[] }> }

/** `/e-paper`, `/e-paper/2026-12-30` or `/e-paper/2026-12-30/4`. */
async function read(params: Props['params']) {
  const { locale: raw, slug = [] } = await params;
  const [date, page = '1'] = slug;
  if (slug.length > 2 || (date !== undefined && !isDay(date)) || !/^[1-8]$/.test(page)) notFound();
  return { locale: isLocale(raw) ? raw : ('en' as const), date, page: Number(page) - 1 };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, date, page } = await read(params);
  const bn = locale === 'bn';
  const day = date && formatDate(dayDate(date).toISOString(), locale);
  const name = bn ? 'ই-পেপার' : 'E-paper';
  const meta = pageMetadata({
    title: day ? `${name}, ${day}${page ? `: ${PAGE_NAMES[locale][page]}` : ''}` : name,
    description: bn ? 'দ্য নেক্সট নিউজের আট পৃষ্ঠার ডিজিটাল পত্রিকা: পাতা উল্টে পড়ুন বা পিডিএফ ডাউনলোড করুন।' : 'The eight-page digital newspaper of The Next News: turn the pages or download the PDF.',
    path: `/e-paper${date ? `/${date}${page ? `/${page + 1}` : ''}` : ''}`, locale,
  });
  // Days without an edition are for finding the way, not for search engines.
  return date && !(await liveEditions(locale)).some((e) => e.date === date) ? { ...meta, robots: { index: false, follow: true } } : meta;
}

export default async function Page({ params }: Props) {
  const { locale, date: asked, page } = await read(params);
  const editions = await liveEditions(locale);
  const today = editionDay();
  const date = asked ?? editions[0]?.date ?? today;
  const chosen = editions.find((e) => e.date === date);
  if (!chosen && date > today) notFound();
  const days = editions.map((e) => e.date);
  const [content, data, past] = await Promise.all([
    getContent(locale),
    chosen ? editionData(chosen) : null,
    covers(editions.filter((e) => e.date !== date).slice(0, 6)),
  ]);
  let edition: ReaderEdition | null = null;
  if (chosen && data) {
    const shown = new Set(data.pages[page]!.stories.map((s) => s.id));
    edition = {
      revision: chosen.revision,
      pages: data.pages,
      stories: Object.fromEntries(Object.values(data.stories).map((s) => [s.id, shown.has(s.id) ? s : { ...s, paragraphs: undefined }])),
      open: Object.fromEntries(content.pick(Object.keys(data.stories)).map((a) => [a.id, articleHref(a)])),
    };
  }
  return <EpaperReader key={`${date}-${chosen?.revision}`} locale={locale} date={date} today={today} days={days} page={page} edition={edition} past={past} previous={nearestDay(days, date, -1)} next={nearestDay(days, date, 1)} />;
}
