# Deployment guide

## Environments

| Environment | Trigger | Vercel env scope | Neon branch |
|---|---|---|---|
| Production (`www.nextnews.online`) | push or merge to `main` | Production | `production` (`br-autumn-sunset-bioko7n6`) |
| Preview | push to `feature/backend-integration` | Preview, branch-scoped to `feature/backend-integration` | `preview` (`br-small-pine-bifppi9u`) |
| Local | `docker compose up -d` | — | Docker Postgres 17 (`db` service) |

- Production and preview credentials are different; each environment can only reach its own Neon endpoint.
- Preview variables are scoped to the feature branch. A preview from any other branch therefore has no database and runs on the bundled demo data.

## Required environment variables

| Variable | Notes |
|---|---|
| `DATABASE_URL` | The Neon **pooled** URL (`-pooler` host). Used at runtime. |
| `DATABASE_URL_UNPOOLED` | The Neon **direct** URL. Used only by migrations during the build. |
| `PAYLOAD_SECRET` | 64 hex characters. |
| `TNN_ADMIN_PATH` | The private admin entry path. |
| `TNN_ADMIN_ACCESS_KEY_SHA256`, `TNN_SUPER_ADMIN_KEY_SHA256` | SHA-256 hashes of the two admin keys. |
| `TNN_ADMIN_SESSION_SECRET` | 64 hex characters. |
| `NEXT_PUBLIC_SITE_URL` | Production only. |

The local copies of these values are in git-ignored files:
- `.env.vercel-production.local` holds production, including the plain admin keys.
- `.env.preview.local` holds preview.

Next.js does not load either file name automatically, so a local build can never connect to production by accident.

## What a Vercel build does

`vercel.json` pins functions to `sin1` (Singapore), the same region as the Neon database. Before this, functions ran in
`iad1` (US East), so every query crossed the Pacific and each admin sign-in step took 3–5 seconds.

`vercel.json` also sets the build command to `pnpm vercel-build`, which runs [scripts/vercel-build.mjs](../scripts/vercel-build.mjs):

1. If a database is configured, it runs `pnpm db:setup` over the direct URL:
   - `payload migrate` applies pending migrations and skips migrations that are already applied.
   - `payload run scripts/seed.ts` seeds only when `doc:settings` is missing. The seed is a single transaction.
2. If this is a production build (`VERCEL_ENV=production`) and no database is configured, the build fails on purpose.
3. It runs `next build`.

## Release procedure

1. On the feature branch, run `pnpm lint`, `pnpm typecheck` and `pnpm build`.
2. Push the branch and open a pull request.
   - [.github/workflows/e2e.yml](../.github/workflows/e2e.yml) waits for that commit's Vercel preview and runs the
     Playwright suite against it.
   - The admin and backend tests run only if the `PREVIEW_ADMIN_*` repository secrets are set. Otherwise run them
     locally with `BASE_URL`, `ADMIN_PATH` and the preview keys from `.env.preview.local`.
   - On Windows Git Bash, set `MSYS_NO_PATHCONV=1`.
3. Create a Neon restore branch: `neon branches create --project-id little-mode-52928393 --name backup-<date> --parent production`.
4. Merge into `main` and push. Vercel then builds and promotes production.
5. Check `https://www.nextnews.online/api/health` and expect `{"status":"ok","database":"ok"}`.
6. Smoke-test `/`, `/bn` and one article, then sign in to the admin.

## Rollback

- **Application:** run `vercel rollback <previous-production-deployment-url>`, or use Deployments → Promote in the Vercel dashboard.
  - The previous database-backed production deployment is `zippy-carbon-v09j4mq-idi1af9l0-md-sazid9089s-projects.vercel.app`. It uses the same schema, so it is a safe rollback.
  - The static demo frontend, `zippy-carbon-v09j4mq-reu4iuzp2-md-sazid9089s-projects.vercel.app`, does not use the database, so it is a last resort that is always safe.
- **Database:** migrations only add tables.
  - To recover data, restore the `production` branch from the backup branch, or use point-in-time restore. See [DATABASE_OPERATIONS.md](DATABASE_OPERATIONS.md).
- **Code:** revert the merge commit on `main` and push.
