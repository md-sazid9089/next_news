import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Tells every server process of this installation that newsroom records may have changed, without asking the database.
 *
 * A write replaces the token in one small file after its transaction has committed. A reader that saw the same token
 * before reading the database can therefore keep trusting what it read: no write has finished since. This lets an
 * unchanged page be refreshed with no database query at all, so the database can suspend while nobody is publishing.
 *
 * Only valid where all processes share one disk, as on a single Node host. Where they do not (Vercel) or where the file
 * cannot be written, `changeToken` returns null and callers check the database every time, as before.
 */
const FILE = path.join(/* turbopackIgnore: true */ process.cwd(), '.next', 'cache', 'records-changed');

/** How long an unchanged token is trusted before the database is asked anyway; it bounds the effect of edits made outside the app. */
const DEFAULT_TRUST_SECONDS = 3600;

export function trustMs(env: Record<string, string | undefined> = process.env): number {
  if (env.VERCEL) return 0;
  const raw = env.TNN_RECORDS_TRUST_SECONDS?.trim();
  const seconds = raw ? Number(raw) : DEFAULT_TRUST_SECONDS;
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 86_400) * 1000 : 0;
}

/** Call after a write has committed. */
export function announceChange(file = FILE): boolean {
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, randomUUID());
    return true;
  } catch {
    return false;
  }
}

/** The current token, or null when changes cannot be signalled here. Read it before the database, never after. */
export function changeToken(file = FILE): string | null {
  if (!trustMs()) return null;
  try {
    // Empty for an instant while another process replaces it: treated as unknown, so the database is asked.
    return readFileSync(file, 'utf8') || null;
  } catch {
    // First read since the build: prove that this process can write the file before relying on it.
    if (!announceChange(file)) return null;
    try {
      return readFileSync(file, 'utf8') || null;
    } catch {
      return null;
    }
  }
}
