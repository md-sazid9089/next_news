import type { Campaign } from '../admin/types';

export const videoPlacements = ['spotlight-video', 'after-spotlight-video'];
export const isVideo = (placement: string) => videoPlacements.includes(placement);

/** Never pass user-supplied hosts, query parameters or iframe HTML to the player. */
export function youtubeId(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 500 || !/^https:\/\/[^\s\\]+$/i.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.port || url.username || url.password) return null;
    const path = url.pathname.replace(/\/$/, '');
    let id: string | null;
    if (url.hostname === 'youtu.be') id = path.slice(1);
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
      id = path === '/watch' ? url.searchParams.get('v') : path.match(/^\/(?:embed|shorts|live)\/([^/]+)$/)?.[1] ?? null;
    } else return null;
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}

export function validDestination(value: string) {
  try {
    const url = new URL(value);
    return /^https:\/\/[^\s\\"'<>]{1,500}$/.test(value) && !url.username && !url.password && url.hostname.includes('.');
  } catch { return false; }
}

export function selectVideo(campaigns: Campaign[], placement: string, now: number) {
  if (!isVideo(placement)) return;
  return campaigns.filter((c) => c.placementId === placement && !c.paused &&
    Date.parse(c.startsAt) <= now && now < Date.parse(c.endsAt) && youtubeId(c.youtubeUrl) && validDestination(c.href))
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))[0];
}
