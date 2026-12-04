import Link from 'next/link';
import type { Category } from '@/types/category';
import styles from './pages.module.css';

/** Horizontal subcategory bar shown under the main navigation on section pages. */
export function SubNav({ category, active }: { category: Category; active?: string }) {
  return (
    <nav aria-label={`${category.name} sections`} className={styles.subNav}>
      <ul>
        {category.subcategories.map((sub) => (
          <li key={sub.slug}>
            <Link
              href={`/${category.slug}/${sub.slug}`}
              aria-current={active === sub.slug ? 'page' : undefined}
              className={active === sub.slug ? styles.subNavActive : undefined}
            >
              {sub.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
