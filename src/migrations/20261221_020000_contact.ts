import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

export async function up({ db }: MigrateUpArgs) {
  await db.execute(sql`
    CREATE TABLE staff_auth.enquiries (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
      name text NOT NULL, email text NOT NULL, category text NOT NULL, subject text NOT NULL, message text NOT NULL,
      status text NOT NULL DEFAULT 'unread' CHECK (status IN ('unread','read','archived')),
      delivery text NOT NULL DEFAULT 'pending' CHECK (delivery IN ('pending','sent','failed'))
    );
    CREATE INDEX enquiries_created ON staff_auth.enquiries (created_at DESC);
  `);
}
export async function down({ db }: MigrateDownArgs) {
  await db.execute(sql`DROP TABLE staff_auth.enquiries`);
}
