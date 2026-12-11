import { SearchBox } from '@/components/common/SearchBox';
import { RegionalNewsSearch } from '@/components/homepage/RegionalNewsSearch';
import { ListingPage } from '@/components/pages/ListingPage';
import { isLocale } from '@/i18n/config';
import { divisionLabel, districtLabel } from '@/i18n/content';
import { localizeDigits } from '@/i18n/format';
import { t } from '@/i18n/messages';
import { getContent } from '@/lib/content';
import { pageMetadata } from '@/lib/seo';

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  return pageMetadata({ title: t(locale, 'searchPageTitle'), description: t(locale, 'searchPageDescription'), path: '/search', locale });
}

export default async function SearchPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const division = one(sp.division);
  const district = one(sp.district);
  const results = q || division ? (await getContent(locale)).search({ q, division: division || undefined, district: district || undefined }) : [];
  const scope = [district ? districtLabel(district, locale) : '', division ? divisionLabel(division, locale) : ''].filter(Boolean).join(', ');
  const title = q ? `${t(locale, 'searchResultsFor')} “${q}”` : scope ? `${t(locale, 'newsFrom')} ${scope}` : t(locale, 'searchPageTitle');
  const count = results.length;
  const intro = q || scope
    ? t(locale, count === 1 ? 'resultCount' : 'resultsCount', { count: localizeDigits(count, locale) })
    : t(locale, 'searchIntro');

  return (
    <ListingPage title={title} articles={results} intro={intro} empty={t(locale, 'noResults')}>
      <div style={{ maxWidth: 640, marginBottom: 32 }}>
        <SearchBox key={q} initialQuery={q} id="search-page-input" />
      </div>
      {!q && <RegionalNewsSearch key={`${division}-${district}`} initialDivision={division} initialDistrict={district} />}
    </ListingPage>
  );
}
