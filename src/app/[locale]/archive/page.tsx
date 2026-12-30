import type { Metadata } from 'next';
import { ArchivePage } from '@/components/archive/ArchivePage';
import { isLocale } from '@/i18n/config';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 300;

interface Props { params: Promise<{ locale: string }> }
const localeOf = async (params: Props['params']) => { const { locale } = await params; return isLocale(locale) ? locale : 'en'; };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await localeOf(params);
  return pageMetadata({
    title: locale === 'bn' ? 'আর্কাইভ' : 'Archive', path: '/archive', locale,
    description: locale === 'bn' ? 'তারিখ ধরে দ্য নেক্সট নিউজের প্রকাশিত সব সংবাদ।' : 'Every story published by The Next News, by date.',
  });
}

export default async function Page({ params }: Props) {
  return <ArchivePage locale={await localeOf(params)} query={{}} />;
}
