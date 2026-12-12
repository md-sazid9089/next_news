/**
 * Raw SQL access to the `staff_auth` schema through Payload's own pg pool (one pool per instance, max 3 connections).
 * Every query is parameterised. Errors propagate, so a database outage makes protected operations fail closed.
 */
import { getCms, hasDatabase } from '@/cms/client';

type QueryResultRow = object;
interface PoolClient extends Queryable {
  release(): void;
}
interface Pool extends Queryable {
  connect(): Promise<PoolClient>;
}

export interface Queryable {
  query<R extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]): Promise<{ rows: R[]; rowCount: number | null }>;
}

async function pool(): Promise<Pool> {
  if (!hasDatabase()) throw new Error('Staff authentication requires the database');
  const cms = await getCms();
  const found = (cms.db as unknown as { pool?: Pool }).pool;
  if (!found) throw new Error('Database pool unavailable');
  return found;
}

export async function q<R extends QueryResultRow = QueryResultRow>(text: string, values: unknown[] = []): Promise<R[]> {
  const result = await (await pool()).query<R>(text, values);
  return result.rows;
}

export async function one<R extends QueryResultRow = QueryResultRow>(text: string, values: unknown[] = []): Promise<R | null> {
  return (await q<R>(text, values))[0] ?? null;
}

/** Runs `work` in one READ COMMITTED transaction; row locks (FOR UPDATE) inside it serialise competing requests. */
export async function tx<T>(work: (client: Queryable) => Promise<T>): Promise<T> {
  const client: PoolClient = await (await pool()).connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function txOne<R extends QueryResultRow = QueryResultRow>(client: Queryable, text: string, values: unknown[] = []): Promise<R | null> {
  return (await client.query<R>(text, values)).rows[0] ?? null;
}
