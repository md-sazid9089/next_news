import Link from '@/components/i18n/LocaleLink';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import type { Category } from '@/types/category';
import styles from './pages.module.css';

/** Horizontal subcategory bar shown under the main navigation on section pages. */
export function SubNav({ category, active, locale = 'en' }: { category: Category; active?: string; locale?: Locale }) {
  return (
    <nav aria-label={t(locale, 'subSections', { name: category.name })} className={styles.subNav}>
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
