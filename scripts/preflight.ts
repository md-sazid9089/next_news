/**
 * Runs before `next build` and stops a deployment that would come up broken: a missing admin path (the admin then
 * answers 404 by design), incomplete sign-in secrets, or a database whose migrations have not been applied.
 *
 *  - TNN_DEPLOY_ENV=production or preview: problems fail the build, so the previous deployment stays live.
 *  - Not set (local builds, CI, other hosts): the same findings are printed as warnings only.
 *
 * Read-only: it never applies a migration. It prints variable names, never values, and no database error text.
 */
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DEV_ADMIN_PATH, resolveAdminBasePath } from '../src/admin/paths.ts';
import { DEPLOY_STAGES, deployStage, indexingAllowed } from '../src/config/deployment.ts';
import { readStaffConfig } from '../src/staff/config.ts';

type Env = Record<string, string | undefined>;

const HEX64 = /^[0-9a-f]{64}$/i;
const TEMPORARY = /\.(hostingersite\.com|vercel\.app)$/i;

/** Configuration findings for one environment. Exported for the unit tests. */
export function checkEnvironment(env: Env) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const stage = deployStage(env);
  const has = (name: string) => Boolean(env[name]?.trim());

  if (has('TNN_DEPLOY_ENV') && !(DEPLOY_STAGES as readonly string[]).includes(env.TNN_DEPLOY_ENV!.trim())) {
    errors.push(`TNN_DEPLOY_ENV must be one of: ${DEPLOY_STAGES.join(', ')}.`);
  }

  const base = resolveAdminBasePath(env.TNN_ADMIN_PATH, 'production');
  if (!has('TNN_ADMIN_PATH')) errors.push('TNN_ADMIN_PATH is not set: every admin URL will answer 404.');
  else if (!base || base === DEV_ADMIN_PATH) errors.push('TNN_ADMIN_PATH is not an acceptable private path: every admin URL will answer 404.');

  if (!has('DATABASE_URL') && !has('POSTGRES_URL')) errors.push('DATABASE_URL is not set: the site would show the bundled demo stories.');
  if (!has('PAYLOAD_SECRET')) errors.push('PAYLOAD_SECRET is not set: the site would show the bundled demo stories.');

  const staff = readStaffConfig({ ...env, NODE_ENV: 'production' });
  if (staff.mode !== 'legacy' && !staff.ready) {
    errors.push(`STAFF_AUTH_MODE=${staff.mode} is not fully configured, so the shared keys would stay in use.`);
  }
  if (staff.mode !== 'legacy' || (has('STAFF_AUTH_MODE') && staff.problems.some((p) => p.startsWith('STAFF_AUTH_MODE')))) {
    for (const problem of staff.problems) (staff.ready ? warnings : errors).push(`${problem}.`);
    if (staff.email.transport === 'disabled') warnings.push('Email is off: password resets, invitations and security notices cannot be sent.');
  }
  if (staff.mode !== 'staff') {
    for (const name of ['TNN_ADMIN_ACCESS_KEY_SHA256', 'TNN_SUPER_ADMIN_KEY_SHA256']) {
      if (!HEX64.test(env[name]?.trim() ?? '')) errors.push(`${name} is missing or is not a SHA-256 hex digest: shared-key sign-in cannot work.`);
    }
    if ((env.TNN_ADMIN_SESSION_SECRET ?? '').length < 32) errors.push('TNN_ADMIN_SESSION_SECRET must be at least 32 characters: shared-key sign-in cannot work.');
  }

  let host = '';
  try {
    const raw = env.NEXT_PUBLIC_SITE_URL?.trim() ?? '';
    host = raw ? new URL(/^https?:\/\//.test(raw) ? raw : `https://${raw}`).hostname : '';
  } catch {
    errors.push('NEXT_PUBLIC_SITE_URL is not a valid URL.');
  }
  if (!host) warnings.push('NEXT_PUBLIC_SITE_URL is not set: canonical links use the built-in production address.');
  if (stage === 'production' && TEMPORARY.test(host)) errors.push("NEXT_PUBLIC_SITE_URL is a provider's temporary address on a production deployment.");
  if (stage === 'preview' && has('TNN_ALLOW_INDEXING')) warnings.push('TNN_ALLOW_INDEXING has no effect on a preview deployment.');

  if (stage === 'production' && !indexingAllowed(env)) warnings.push('Search engines are asked not to index this production site (TNN_ALLOW_INDEXING=false or a temporary address).');
  if (!stage) warnings.push('TNN_DEPLOY_ENV is not set: robots.txt blocks search engines and link previews such as Facebook.');

  const cloud = (has('CLOUDINARY_CLOUD_NAME') || has('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME')) && has('CLOUDINARY_API_KEY') && has('CLOUDINARY_API_SECRET');
  if (!cloud) warnings.push('The CLOUDINARY_* variables are incomplete: uploaded photos will not load and uploads fail.');
  return { stage, errors, warnings };
}

/** Migration names that exist in the code but not in the database. */
async function pendingMigrations(env: Env): Promise<string[]> {
  const expected = readdirSync(new URL('../src/migrations/', import.meta.url))
    .filter((f) => /^\d{8}_\d{6}.*\.ts$/.test(f))
    .map((f) => f.slice(0, -3));
  const pg = createRequire(fileURLToPath(import.meta.resolve('@payloadcms/db-postgres')))('pg');
  const client = new pg.Client({ connectionString: (env.DATABASE_URL || env.POSTGRES_URL)!.trim(), connectionTimeoutMillis: 15_000, query_timeout: 15_000 });
  await client.connect();
  try {
    const { rows } = await client.query('select name from payload_migrations');
    const applied = new Set(rows.map((r: { name: string }) => r.name));
    return expected.filter((name) => !applied.has(name));
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function main() {
  // The same .env files Next itself reads, for hosts that write variables to a file instead of the process.
  createRequire(fileURLToPath(import.meta.resolve('next/package.json')))('@next/env').loadEnvConfig(process.cwd(), false, { info() {}, error: console.error });
  const { stage, errors, warnings } = checkEnvironment(process.env);
  if ((process.env.DATABASE_URL || process.env.POSTGRES_URL) && process.env.PAYLOAD_SECRET) {
    try {
      const pending = await pendingMigrations(process.env);
      if (pending.length) errors.push(`The database is missing migrations: ${pending.join(', ')}. Apply them on purpose with "pnpm db:migrate", then deploy again.`);
    } catch (error) {
      errors.push(`The database could not be checked (${(error as { code?: string } | null)?.code ?? 'no error code'}).`);
    }
  }
  const strict = Boolean(process.env.TNN_DEPLOY_ENV?.trim()) && stage !== 'development';
  console.log(`Preflight: stage ${stage ?? 'not declared'}, ${strict ? 'strict' : 'warnings only'}.`);
  for (const text of errors) console.log(`  ${strict ? 'ERROR' : 'WARNING'}: ${text}`);
  for (const text of warnings) console.log(`  WARNING: ${text}`);
  if (!errors.length && !warnings.length) console.log('  All checks passed.');
  if (strict && errors.length) {
    console.error(`Preflight stopped the build: ${errors.length} problem(s) above.`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
