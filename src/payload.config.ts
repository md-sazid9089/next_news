import path from 'node:path';
import { postgresAdapter } from '@payloadcms/db-postgres';
import { buildConfig, type EmailAdapter } from 'payload';
import { MediaFiles, Records } from './cms/collections';

// Neon serves publicly trusted certificates, so verify the host as well as encrypt.
const databaseUrl = (process.env.DATABASE_URL || process.env.POSTGRES_URL)?.replace(/([?&])sslmode=require\b/, '$1sslmode=verify-full');
const secret = process.env.PAYLOAD_SECRET;
if (!databaseUrl || !secret || secret.length < 32) {
  throw new Error('DATABASE_URL and a PAYLOAD_SECRET of at least 32 characters are required.');
}

/**
 * Nothing here sends mail through Payload: it has no auth collection, and every newsroom email goes through
 * `src/staff/email.ts` (Resend). Declaring that stops Payload's "No email adapter provided" start-up warning and its
 * default of writing messages to the log; an accidental use fails loudly instead.
 */
const noPayloadEmail: EmailAdapter = () => ({
  name: 'unused',
  defaultFromAddress: 'noreply@auth.nextnews.online',
  defaultFromName: 'The Next News',
  sendEmail: async () => {
    throw new Error('Payload email is not used. Send mail through src/staff/email.ts.');
  },
});

export default buildConfig({
  secret,
  db: postgresAdapter({
    // A new connection costs about seven round trips to Neon, so one long-running server keeps idle ones for four minutes,
    // less than the five after which Neon suspends. Idle connections do not keep Neon awake.
    pool: { connectionString: databaseUrl, max: 3, connectionTimeoutMillis: 20_000, idleTimeoutMillis: process.env.VERCEL ? 30_000 : 240_000, keepAlive: true },
    push: false,
    migrationDir: path.resolve(process.cwd(), 'src/migrations'),
  }),
  collections: [Records, MediaFiles],
  email: noPayloadEmail,
  admin: { disable: true },
  telemetry: false,
  typescript: { autoGenerate: false },
});
