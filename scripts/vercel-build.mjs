/**
 * Vercel build: prepare the database when one is configured, then build.
 * Migrations use the direct (non-pooled) Neon URL when available, as PgBouncer's
 * transaction mode does not support session state. Seeding only fills an empty
 * database and never modifies existing content.
 */
import { execSync } from 'node:child_process';

const run = (command, env = process.env) => execSync(command, { stdio: 'inherit', env });
const pooled = process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (pooled && process.env.PAYLOAD_SECRET) {
  const direct = process.env.DATABASE_URL_UNPOOLED || pooled;
  run('pnpm db:setup', { ...process.env, DATABASE_URL: direct });
} else if (process.env.VERCEL_ENV === 'production') {
  // Never ship production on demo data by accident.
  console.error('Production build requires DATABASE_URL and PAYLOAD_SECRET.');
  process.exit(1);
} else {
  console.log('No database configured: building with bundled demo content.');
}
run('pnpm next build');
