import Link from '@/components/i18n/LocaleLink';
import styles from './SectionHeading.module.css';

interface Props {
  title: string;
  href?: string;
  as?: 'h1' | 'h2';
  className?: string;
}

/** Section title with the reference site's triple hairline rule underneath. */
export function SectionHeading({ title, href, as: Tag = 'h2', className }: Props) {
  return (
    <div className={`${styles.wrapper} ${className ?? ''}`}>
      <Tag className={styles.title}>{href ? <Link href={href}>{title}</Link> : title}</Tag>
    </div>
  );
}
