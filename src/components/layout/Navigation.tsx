import Link from 'next/link';
import { mainNavCategories } from '@/data/categories';
import styles from './Navigation.module.css';

/**
 * Primary category navigation. Dropdowns open on hover and on keyboard focus
 * (`:focus-within`), matching the reference's hover menus.
 */
export function Navigation({ compact }: { compact?: boolean }) {
  return (
    <nav aria-label="Main" className={`${styles.nav} ${compact ? styles.compact : ''}`}>
      <ul className={styles.list}>
        {mainNavCategories.map((category) => (
          <li key={category.slug} className={styles.item}>
            <Link href={`/${category.slug}`} className={styles.link} aria-haspopup="true">
              {category.name}
              <svg width="8" height="6" viewBox="0 0 8 6" aria-hidden="true" className={styles.caret}>
                <path d="M1 1.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.3" />
              </svg>
            </Link>
            <ul className={styles.dropdown}>
              {category.subcategories
                .filter((s) => s.slug !== 'bangladesh' && s.slug !== 'life-living')
                .map((sub) => (
                  <li key={sub.slug}>
                    <Link href={`/${category.slug}/${sub.slug}`} className={styles.dropdownLink}>
                      {sub.name}
                    </Link>
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ul>
    </nav>
  );
}
