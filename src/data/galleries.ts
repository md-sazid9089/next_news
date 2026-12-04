import type { ArticleImage, Gallery } from '@/types/article';
import { minutesAgo } from '@/lib/edition';

const P = (key: string, alt: string, position = 'center'): ArticleImage => ({
  src: `/images/photos/${key}.jpg`,
  alt,
  position,
  caption: `${alt}. Illustrative photo: AI-generated for this educational demo.`,
});

const pool: ArticleImage[] = [
  P('fog', 'Commuters walk through dense winter fog on a highway'),
  P('river', 'Passenger boats wait at a riverbank landing'),
  P('street', 'Rickshaws queue at a Dhaka intersection'),
  P('paddy', 'A farmer tends young rice seedlings'),
  P('port', 'Containers stacked at a river port at sunrise'),
  P('campus', 'Students cross a campus courtyard'),
  P('theatre', 'Folk performers on stage during a festival'),
  P('garment', 'Workers on a busy factory floor'),
  P('football', 'Players chase the ball during a league match'),
  P('cricket', 'A batter plays a drive under floodlights'),
];

function rotate<T>(arr: T[], by: number): T[] {
  return [...arr.slice(by), ...arr.slice(0, by)];
}

/** Daily photo galleries, newest first. Titles follow a date-stamped format. */
const days = [4, 3, 2, 1, 30, 29, 28, 27, 26];

export const galleries: Gallery[] = days.map((day, i) => {
  const month = day > 4 ? 11 : 12;
  const stamp = `2026.${month}.${day.toString().padStart(2, '0')}`;
  const photos = rotate(pool, i % pool.length).slice(0, 6);
  return {
    id: `g${i + 1}`,
    slug: `todays-gallery-${stamp.replace(/\./g, '-')}`,
    title: `Today's Gallery (${stamp})`,
    publishedAt: minutesAgo(i * 1440 + 120),
    cover: photos[0]!,
    photos,
    summary: 'A selection of the day’s photographs from around the country.',
  };
});

export function getGallery(slug: string): Gallery | undefined {
  return galleries.find((g) => g.slug === slug);
}
