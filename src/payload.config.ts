import path from 'node:path';
import { postgresAdapter } from '@payloadcms/db-postgres';
import { buildConfig } from 'payload';
import { MediaFiles, Records } from './cms/collections';

// Neon serves publicly trusted certificates, so verify the host as well as encrypt.
const databaseUrl = (process.env.DATABASE_URL || process.env.POSTGRES_URL)?.replace(/([?&])sslmode=require\b/, '$1sslmode=verify-full');
const secret = process.env.PAYLOAD_SECRET;
if (!databaseUrl || !secret || secret.length < 32) {
  throw new Error('DATABASE_URL and a PAYLOAD_SECRET of at least 32 characters are required.');
}

export default buildConfig({
  secret,
  db: postgresAdapter({
    pool: { connectionString: databaseUrl, max: 3, connectionTimeoutMillis: 20_000, idleTimeoutMillis: 30_000 },
    push: false,
    migrationDir: path.resolve(process.cwd(), 'src/migrations'),
  }),
  collections: [Records, MediaFiles],
  admin: { disable: true },
  telemetry: false,
  typescript: { autoGenerate: false },
});
