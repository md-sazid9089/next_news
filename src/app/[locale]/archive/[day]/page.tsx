import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArchivePage } from '@/components/archive/ArchivePage';
import { isLocale } from '@/i18n/config';
import { isDay } from '@/lib/archive';
import { dayDate, formatLongDate } from '@/lib/edition';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 300;
/** Days are rendered when first visited, then cached like every other public page. */
export const generateStaticParams = () => [];

interface Props { params: Promise<{ locale: string; day: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: raw, day } = await params;
  if (!isDay(day)) return {};
  const locale = isLocale(raw) ? raw : 'en';
  const date = formatLongDate(dayDate(day), locale);
  return pageMetadata({ title: locale === 'bn' ? `আর্কাইভ: ${date}` : `Archive: ${date}`, path: `/archive/${day}`, locale });
}

export default async function Page({ params }: Props) {
  const { locale, day } = await params;
  if (!isDay(day)) notFound();
  return <ArchivePage locale={isLocale(locale) ? locale : 'en'} query={{ day }} />;
}
