import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArticlePage } from '@/components/pages/ArticlePage';
import { CategoryPage } from '@/components/pages/CategoryPage';
import { StaticPageView } from '@/components/pages/StaticPageView';
import { allRouteSegments, resolveRoute } from '@/lib/routing';
import { pageMetadata } from '@/lib/seo';

export const dynamicParams = false;

export function generateStaticParams() {
  return allRouteSegments().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<'/[...slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const route = resolveRoute(slug);
  const path = `/${slug.join('/')}`;
  switch (route.kind) {
    case 'article':
      return pageMetadata({ title: route.article.headline, description: route.article.summary, path });
    case 'category': {
      const sub = route.category.subcategories.find((s) => s.slug === route.subcategory);
      return pageMetadata({ title: sub ? `${sub.name} — ${route.category.name}` : route.category.name, description: route.category.description, path });
    }
    case 'static':
      return pageMetadata({ title: route.page.title, path });
    default:
      return {};
  }
}

export default async function CatchAllPage({ params }: PageProps<'/[...slug]'>) {
  const { slug } = await params;
  const route = resolveRoute(slug);
  switch (route.kind) {
    case 'article':
      return <ArticlePage article={route.article} />;
    case 'category':
      return <CategoryPage category={route.category} subcategory={route.subcategory} />;
    case 'static':
      return <StaticPageView page={route.page} />;
    default:
      notFound();
  }
}
