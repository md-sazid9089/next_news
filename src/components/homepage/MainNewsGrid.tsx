import type { Article } from '@/types/article';
import { AdvertisementRail } from './AdvertisementRail';
import { LeadStory } from './LeadStory';
import { SupportingStories } from './SupportingStories';
import { TopNews } from './TopNews';
import styles from './MainNewsGrid.module.css';

interface Props {
  topNews: Article[];
  lead: Article;
  carousel: Article[];
  supporting: { withImage: Article[]; textOnly: Article[] };
}

/**
 * Opening editorial block: a 12-column grid (gap 10px) split 3 / 4 / 2 / 3.
 * On tablet and mobile the lead moves first, followed by Top News,
 * the supporting stories (two-up) and the ad rail.
 */
export function MainNewsGrid({ topNews, lead, carousel, supporting }: Props) {
  return (
    <div className={styles.section}>
      <div className={styles.grid}>
        <TopNews articles={topNews} />
        <LeadStory lead={lead} carousel={carousel} />
        <SupportingStories {...supporting} />
        <AdvertisementRail />
      </div>
    </div>
  );
}
