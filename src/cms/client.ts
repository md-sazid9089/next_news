import { AsyncLocalStorage } from 'node:async_hooks';
import type { Payload } from 'payload';

/** The site runs on bundled demo data until both variables are configured. */
export function hasDatabase(): boolean {
  return Boolean((process.env.DATABASE_URL || process.env.POSTGRES_URL) && process.env.PAYLOAD_SECRET);
}

const attached = globalThis as unknown as { __tnnPoolAttached?: boolean; __tnnPoolWatched?: unknown };

export async function getCms(): Promise<Payload> {
  const [{ getPayload }, { default: config }] = await Promise.all([import('payload'), import('@/payload.config')]);
  const payload = await getPayload({ config });
  const { pool: idle } = payload.db as unknown as { pool?: { on(event: 'error', listener: (error: Error) => void): void } };
  if (idle && attached.__tnnPoolWatched !== idle) {
    // The database may close an idle connection. The pool replaces it; without a listener the error would stop the server.
    idle.on('error', (error) => console.warn('Idle database connection closed:', error.message));
    attached.__tnnPoolWatched = idle;
  }
  if (!attached.__tnnPoolAttached && process.env.VERCEL) {
    // Lets Vercel Fluid compute close idle connections before an instance is suspended.
    const pool = (payload.db as unknown as { pool?: Parameters<typeof import('@vercel/functions').attachDatabasePool>[0] }).pool;
    if (pool) {
      const { attachDatabasePool } = await import('@vercel/functions');
      attachDatabasePool(pool);
      attached.__tnnPoolAttached = true;
    }
  }
  return payload;
}

const transaction = new AsyncLocalStorage<string>();

/** Request context for Local API calls, so they join the active transaction. */
export function txReq(): { req?: { transactionID: string } } {
  const id = transaction.getStore();
  return id ? { req: { transactionID: id } } : {};
}

/** Every newsroom write and sign-in counter update goes through here: one transaction, one writer at a time. */
const LOCK_KEY = 7_406_211;

export async function withWriteLock<T>(work: () => Promise<T>): Promise<T> {
  if (transaction.getStore()) return work();
  const cms = await getCms();
  const { sql } = await import('@payloadcms/db-postgres');
  const id = (await cms.db.beginTransaction()) as string;
  try {
    const session = (cms.db as unknown as { sessions: Record<string, { db: { execute: (q: unknown) => Promise<unknown> } }> }).sessions[id];
    await session!.db.execute(sql`select pg_advisory_xact_lock(${LOCK_KEY})`);
    const result = await transaction.run(id, work);
    await cms.db.commitTransaction(id);
    return result;
  } catch (error) {
    await cms.db.rollbackTransaction(id);
    throw error;
  }
}
