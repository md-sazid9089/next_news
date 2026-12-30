import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/**
 * E-paper editions (own `epaper` schema) and advertising follow-up fields on the existing enquiries table.
 * Additive: every new column has a default or is nullable, so the previous release keeps working against this schema.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE SCHEMA IF NOT EXISTS epaper;

  CREATE TABLE IF NOT EXISTS epaper.editions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    edition_date date NOT NULL,
    lang text NOT NULL CHECK (lang IN ('en','bn')),
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','published','withdrawn')),
    pages jsonb NOT NULL,
    reviewed jsonb NOT NULL DEFAULT '{}'::jsonb,
    version integer NOT NULL DEFAULT 1,
    revision integer NOT NULL DEFAULT 0,
    publish_at timestamptz,
    published_at timestamptz,
    snapshot jsonb,
    image_srcs text[] NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    UNIQUE (edition_date, lang)
  );
  CREATE INDEX IF NOT EXISTS editions_live_idx ON epaper.editions (lang, edition_date DESC) WHERE status IN ('published','scheduled');

  CREATE TABLE IF NOT EXISTS epaper.pdfs (
    edition_id uuid PRIMARY KEY REFERENCES epaper.editions(id) ON DELETE CASCADE,
    revision integer NOT NULL,
    bytes bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );

  ALTER TABLE staff_auth.enquiries
    ADD COLUMN IF NOT EXISTS phone text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS placement text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS preferred_dates text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS lang text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new','contacted','quoted','won','closed')),
    ADD COLUMN IF NOT EXISTS note text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS campaign_id text,
    ADD COLUMN IF NOT EXISTS updated_at timestamptz;
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE staff_auth.enquiries
    DROP COLUMN IF EXISTS phone, DROP COLUMN IF EXISTS placement, DROP COLUMN IF EXISTS preferred_dates, DROP COLUMN IF EXISTS lang,
    DROP COLUMN IF EXISTS stage, DROP COLUMN IF EXISTS note, DROP COLUMN IF EXISTS campaign_id, DROP COLUMN IF EXISTS updated_at;
  DROP TABLE IF EXISTS epaper.pdfs;
  DROP TABLE IF EXISTS epaper.editions;
  DROP SCHEMA IF EXISTS epaper;
  `);
}
