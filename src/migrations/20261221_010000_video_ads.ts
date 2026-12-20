import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE analytics.ad_events DROP CONSTRAINT ad_events_kind_check,
      ADD CONSTRAINT ad_events_kind_check CHECK (kind IN ('imp','clk','play','pause','complete','video_error'));
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Retain past video events on rollback. Enforce the old vocabulary on new writes.
  await db.execute(sql`
    ALTER TABLE analytics.ad_events DROP CONSTRAINT ad_events_kind_check,
      ADD CONSTRAINT ad_events_kind_check CHECK (kind IN ('imp','clk')) NOT VALID;
  `);
}
