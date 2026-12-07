'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, type FormEvent } from 'react';
import { divisionNames, divisions } from '@/data/regions';
import { districtLabel, divisionLabel } from '@/i18n/content/regions';
import { t } from '@/i18n/messages';
import { useLocale } from '@/i18n/useLocale';
import styles from './RegionalNewsSearch.module.css';

/**
 * "News From Your Area": dependent Division → District selects. Submitting
 * opens the search page filtered by region from the local dataset.
 */
export function RegionalNewsSearch({ initialDivision = '', initialDistrict = '' }: { initialDivision?: string; initialDistrict?: string }) {
  const router = useRouter();
  const locale = useLocale();
  const id = useId();
  const [division, setDivision] = useState(initialDivision);
  const [district, setDistrict] = useState(initialDistrict);
  const districts = division ? divisions[division] ?? [] : [];

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!division) return;
    const params = new URLSearchParams({ division });
    if (district) params.set('district', district);
    router.push(`${locale === 'bn' ? '/bn' : ''}/search?${params.toString()}`);
  };

  return (
    <section className={styles.bar} aria-labelledby={`${id}-heading`}>
      <form className={styles.form} onSubmit={onSubmit}>
        <h2 id={`${id}-heading`} className={styles.heading}>{t(locale, 'newsFromYourArea')}</h2>
        <div className={styles.selects}>
          <label className="visually-hidden" htmlFor={`${id}-division`}>{t(locale, 'division')}</label>
          <select
            id={`${id}-division`}
            className={styles.select}
            value={division}
            onChange={(e) => {
              setDivision(e.target.value);
              setDistrict('');
            }}
          >
            <option value="">{t(locale, 'division')}</option>
            {divisionNames.map((d) => (
              <option key={d} value={d}>{divisionLabel(d, locale)}</option>
            ))}
          </select>
          <label className="visually-hidden" htmlFor={`${id}-district`}>{t(locale, 'district')}</label>
          <select
            id={`${id}-district`}
            className={styles.select}
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            disabled={!division}
          >
            <option value="">{t(locale, 'district')}</option>
            {districts.map((d) => (
              <option key={d} value={d}>{districtLabel(d, locale)}</option>
            ))}
          </select>
        </div>
        <button type="submit" className={styles.button} disabled={!division}>{t(locale, 'searchButton')}</button>
      </form>
    </section>
  );
}
