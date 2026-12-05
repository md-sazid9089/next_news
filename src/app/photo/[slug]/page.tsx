import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SectionHeading } from '@/components/common/SectionHeading';
import { BackButton } from '@/components/pages/BackButton';
import { GalleryViewer } from '@/components/pages/GalleryViewer';
import { galleries, getGallery } from '@/data/galleries';
import { formatDate } from '@/lib/edition';
import styles from '@/components/pages/pages.module.css';
import { pageMetadata } from '@/lib/seo';

export const dynamicParams = false;

export function generateStaticParams() {
  return galleries.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: PageProps<'/photo/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const gallery = getGallery(slug);
  return pageMetadata({ title: gallery?.title ?? 'Gallery', path: `/photo/${slug}` });
}

export default async function GalleryPage({ params }: PageProps<'/photo/[slug]'>) {
  const { slug } = await params;
  const gallery = getGallery(slug);
  if (!gallery) notFound();
  const index = galleries.findIndex((g) => g.slug === slug);
  const prev = galleries[index - 1];
  const next = galleries[index + 1];
  return (
    <div className={`container ${styles.page}`}>
      <div className={styles.articleTop}>
        <BackButton fallback="/photo" />
        <p className="meta">{formatDate(gallery.publishedAt)}</p>
      </div>
      <SectionHeading as="h1" title={gallery.title} href="/photo" />
      <GalleryViewer gallery={gallery} />
      <nav aria-label="Other galleries" className={styles.crumbs} style={{ justifyContent: 'space-between', marginTop: 32, display: 'flex' }}>
        {prev ? <Link href={`/photo/${prev.slug}`}>← {prev.title}</Link> : <span />}
        {next ? <Link href={`/photo/${next.slug}`}>{next.title} →</Link> : <span />}
      </nav>
    </div>
  );
}
