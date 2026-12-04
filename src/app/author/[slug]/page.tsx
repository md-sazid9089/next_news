import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ListingPage } from '@/components/pages/ListingPage';
import { authors, getAuthor } from '@/data/authors';
import { getByAuthor } from '@/lib/articles';
import styles from './author.module.css';

export const dynamicParams = false;

export function generateStaticParams() {
  return authors.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: PageProps<'/author/[slug]'>): Promise<Metadata> {
  const author = getAuthor((await params).slug);
  return { title: author ? author.name : 'Author' };
}

export default async function AuthorPage({ params }: PageProps<'/author/[slug]'>) {
  const author = getAuthor((await params).slug);
  if (!author) notFound();
  return (
    <ListingPage title={author.name} articles={getByAuthor(author.slug)}>
      <div className={styles.profile}>
        <span className={styles.avatar} aria-hidden="true">{author.initials}</span>
        <div>
          <p className={styles.role}>{author.role}</p>
          <p className={styles.bio}>{author.bio}</p>
          <p className={styles.note}>Fictional contributor created for this educational clone.</p>
        </div>
      </div>
    </ListingPage>
  );
}
