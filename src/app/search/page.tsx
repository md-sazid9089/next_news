import { SearchBox } from '@/components/common/SearchBox';
import { RegionalNewsSearch } from '@/components/homepage/RegionalNewsSearch';
import { ListingPage } from '@/components/pages/ListingPage';
import { searchArticles } from '@/lib/articles';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({ title: 'Search', description: 'Search The Next News demonstration headlines, summaries and sections.', path: '/search' });

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function SearchPage({ searchParams }: PageProps<'/search'>) {
  const params = await searchParams;
  const q = one(params.q).trim();
  const division = one(params.division);
  const district = one(params.district);
  const results = q || division ? searchArticles({ q, division: division || undefined, district: district || undefined }) : [];
  const scope = [district, division].filter(Boolean).join(', ');
  const title = q ? `Search results for “${q}”` : scope ? `News from ${scope}` : 'Search';

  return (
    <ListingPage
      title={title}
      articles={results}
      intro={q || scope ? `${results.length} ${results.length === 1 ? 'story' : 'stories'} found in the demonstration archive.` : 'Search headlines, summaries and sections, or browse news by area.'}
      empty={q || scope ? 'No stories match your search. Try a broader keyword or another district.' : ' '}
    >
      <div style={{ maxWidth: 640, marginBottom: 32 }}>
        <SearchBox key={q} initialQuery={q} id="search-page-input" />
      </div>
      {!q && <RegionalNewsSearch key={`${division}-${district}`} initialDivision={division} initialDistrict={district} />}
    </ListingPage>
  );
}
