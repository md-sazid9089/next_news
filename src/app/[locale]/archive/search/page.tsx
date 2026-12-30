import type { Metadata } from 'next';
import { ArchivePage } from '@/components/archive/ArchivePage';
import { isLocale } from '@/i18n/config';
import { isDay } from '@/lib/archive';
import { pageMetadata } from '@/lib/seo';

interface Props { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : 'en';
  return { ...pageMetadata({ title: locale === 'bn' ? 'আর্কাইভে খুঁজুন' : 'Search the archive', path: '/archive/search', locale }), robots: { index: false, follow: true } };
}

export default async function Page({ params, searchParams }: Props) {
  const [{ locale }, sp] = await Promise.all([params, searchParams]);
  const day = one(sp.day);
  return <ArchivePage locale={isLocale(locale) ? locale : 'en'} query={{
    day: isDay(day) ? day : undefined,
    search: { q: one(sp.q).trim().slice(0, 100), section: one(sp.section), page: Math.floor(Number(one(sp.page))) || 1 },
  }} />;
}
