import LocaleLink from '@/components/i18n/LocaleLink';
import { localizedMainNavCategories } from '@/i18n/content';
import { useLocale } from '@/i18n/useLocale';
import { t } from '@/i18n/messages';
import styles from './Navigation.module.css';

export function Navigation({ compact }: { compact?: boolean }) {
  const locale = useLocale();
  const categories = localizedMainNavCategories(locale);
  return (
    <nav aria-label={t(locale, 'mainNav')} className={`${styles.nav} ${compact ? styles.compact : ''}`}>
      <ul className={styles.list}>
        {categories.map((category) => (
          <li key={category.slug} className={styles.item}>
            <LocaleLink href={`/${category.slug}`} className={styles.link} aria-haspopup="true">
              {category.name}
              <svg width="8" height="6" viewBox="0 0 8 6" aria-hidden="true" className={styles.caret}>
                <path d="M1 1.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.3" />
              </svg>
            </LocaleLink>
            <ul className={styles.dropdown}>
              {category.subcategories
                .filter((s) => s.slug !== 'bangladesh' && s.slug !== 'life-living')
                .map((sub) => (
                  <li key={sub.slug}>
                    <LocaleLink href={`/${category.slug}/${sub.slug}`} className={styles.dropdownLink}>
                      {sub.name}
                    </LocaleLink>
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ul>
    </nav>
  );
}
