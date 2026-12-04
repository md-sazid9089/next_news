import { formatLongDate } from '@/lib/edition';
import { Wordmark } from './Wordmark';
import styles from './Header.module.css';

/** Left-aligned nameplate with the edition date beneath it (desktop). */
export function Masthead() {
  return (
    <div className={styles.masthead}>
      <Wordmark size="header" />
      <p className={styles.date}>{formatLongDate()}</p>
    </div>
  );
}
