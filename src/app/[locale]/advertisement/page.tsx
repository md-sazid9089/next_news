import type { Metadata } from 'next';
import { AdvertisePage } from '@/components/advertise/AdvertisePage';
import { isLocale } from '@/i18n/config';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 300;

interface Props { params: Promise<{ locale: string }> }
const localeOf = async (params: Props['params']) => { const { locale } = await params; return isLocale(locale) ? locale : 'en'; };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await localeOf(params);
  return pageMetadata({
    title: locale === 'bn' ? 'বিজ্ঞাপন দিন' : 'Advertise with us', path: '/advertisement', locale,
    description: locale === 'bn' ? 'দ্য নেক্সট নিউজে বিজ্ঞাপনের স্থান, ফাইলের মাপ ও দর জানার ফরম।' : 'Advertising placements, artwork sizes and quotation requests for The Next News.',
  });
}

export default async function Page({ params }: Props) {
  return <AdvertisePage locale={await localeOf(params)} />;
}
