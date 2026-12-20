import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/**
 * First-party analytics (additive, own `analytics` schema). Visitors and sessions are 16-byte keyed HMACs; no IP
 * address, cookie value or user agent string is stored. Every report filters on `day`, hence the day indexes.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE SCHEMA IF NOT EXISTS analytics;

  CREATE TABLE IF NOT EXISTS analytics.pageviews (
    id uuid PRIMARY KEY,
    day date NOT NULL,
    visitor bytea NOT NULL,
    session bytea NOT NULL,
    path text NOT NULL,
    lang text NOT NULL,
    article_id text,
    category text,
    device text NOT NULL,
    ref_source text NOT NULL,
    ref_host text,
    entry boolean NOT NULL,
    engaged_ms integer NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS pageviews_day_idx ON analytics.pageviews (day);
  CREATE INDEX IF NOT EXISTS pageviews_day_article_idx ON analytics.pageviews (day, article_id) WHERE article_id IS NOT NULL;

  CREATE TABLE IF NOT EXISTS analytics.ad_events (
    id uuid PRIMARY KEY,
    day date NOT NULL,
    visitor bytea NOT NULL,
    campaign_id text NOT NULL,
    kind text NOT NULL CHECK (kind IN ('imp', 'clk'))
  );
  CREATE INDEX IF NOT EXISTS ad_events_day_idx ON analytics.ad_events (day, campaign_id);
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Drops collected analytics only; newsroom content is untouched.
  await db.execute(sql`DROP SCHEMA IF EXISTS analytics CASCADE;`);
}
