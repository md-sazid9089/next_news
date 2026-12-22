'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

type Event = Record<string, unknown>;
const ENDPOINT = '/api/collect';
const TICK_MS = 5_000;
const IDLE_MS = 30_000;

const queue: Event[] = [];
let views = 0;
let view: { id: string; ms: number; sent: number } | null = null;
let lastActive = Date.now();

export function trackPlayback(campaign: string, event: 'play' | 'pause' | 'complete' | 'video_error') {
  if (!navigator.webdriver) queue.push({ t: event, id: crypto.randomUUID(), c: campaign });
}

function send(events: Event[], beacon: boolean) {
  if (!events.length) return;
  const body = JSON.stringify({ e: events });
  if (beacon && navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: 'text/plain' }))) return;
  fetch(ENDPOINT, { method: 'POST', body, keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'text/plain' } }).catch(() => {});
}

/** Sends queued ad events plus the current view's engaged time if it grew. */
function flush(beacon: boolean) {
  if (view && view.ms > view.sent) {
    queue.push({ t: 'eng', id: view.id, ms: view.ms });
    view.sent = view.ms;
  }
  send(queue.splice(0), beacon);
}

/**
 * Anonymous first-party reader analytics: one page view per route, engaged time (visible and active within the last
 * 30 s), and impressions/clicks on campaign slots. Automated browsers send nothing.
 */
export function Tracker() {
  const path = usePathname();

  useEffect(() => {
    if (navigator.webdriver) return;
    const active = () => { lastActive = Date.now(); };
    const hide = () => { if (document.visibilityState === 'hidden') flush(true); };
    const tick = window.setInterval(() => {
      if (view && document.visibilityState === 'visible' && Date.now() - lastActive < IDLE_MS) view.ms += TICK_MS;
      if (queue.length) flush(false);
    }, TICK_MS);
    const click = (e: MouseEvent) => {
      const slot = (e.target as Element | null)?.closest?.('[data-campaign]');
      const campaign = slot?.getAttribute('data-campaign');
      if (campaign && (e.target as Element).closest('a')) {
        queue.push({ t: 'clk', id: crypto.randomUUID(), c: campaign });
        flush(true);
      }
    };
    for (const type of ['pointerdown', 'keydown', 'scroll', 'mousemove', 'touchstart'] as const) addEventListener(type, active, { passive: true });
    document.addEventListener('visibilitychange', hide);
    const leave = () => flush(true);
    addEventListener('pagehide', leave);
    document.addEventListener('click', click, true);
    return () => {
      window.clearInterval(tick);
      for (const type of ['pointerdown', 'keydown', 'scroll', 'mousemove', 'touchstart'] as const) removeEventListener(type, active);
      document.removeEventListener('visibilitychange', hide);
      removeEventListener('pagehide', leave);
      document.removeEventListener('click', click, true);
    };
  }, []);

  useEffect(() => {
    if (navigator.webdriver) return;
    flush(false);
    views += 1;
    view = { id: crypto.randomUUID(), ms: 0, sent: 0 };
    lastActive = Date.now();
    send([{ t: 'pv', id: view.id, p: location.pathname, n: views, r: views === 1 ? document.referrer : '' }], false);

    const seen = new Set<string>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const campaign = entry.target.getAttribute('data-campaign');
        if (entry.intersectionRatio < 0.5 || !campaign || seen.has(campaign)) continue;
        seen.add(campaign);
        queue.push({ t: 'imp', id: crypto.randomUUID(), c: campaign });
      }
    }, { threshold: 0.5 });
    document.querySelectorAll('[data-campaign]').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [path]);

  return null;
}
