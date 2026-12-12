# Deployment guide

## Environments

| Environment | Trigger | Vercel env scope | Neon branch |
|---|---|---|---|
| Production (`www.nextnews.online`) | push or merge to `main` | Production | `production` (`br-autumn-sunset-bioko7n6`) |
| Preview | push to `feature/backend-integration` or `feature/phase-1-auth-security` | Preview, branch-scoped to those branches | `preview` (`br-small-pine-bifppi9u`) |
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

Staff authentication (Phase 1) adds these. Every value is server-only, and preview and production use different secrets. See [PHASE_1_ARCHITECTURE.md](PHASE_1_ARCHITECTURE.md#10-configuration) for details.

| Variable | Notes |
|---|---|
| `STAFF_AUTH_MODE` | `legacy` (default when unset), `transition` or `staff`. |
| `STAFF_KEY_PEPPER` | 64 hex characters (`openssl rand -hex 32`). Changing it invalidates every Staff Access Key and recovery code. |
| `MFA_ENCRYPTION_KEY` | 32 random bytes, base64 (`openssl rand -base64 32`). Changing it invalidates every enrolled authenticator. |
| `AUTH_ORIGIN` | `https://www.nextnews.online` in production. Previews fall back to the branch URL. |
| `OWNER_EMAIL` | Owner address used by `bootstrap-owner`. |
| `EMAIL_TRANSPORT` | `resend` in production once the sending domain is verified; `test` on previews only. |
| `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, `AUTH_EMAIL_INVITE_FROM`, `AUTH_EMAIL_REPLY_TO` | Resend email; the senders are on `auth.nextnews.online`. |
| `EMAIL_ALLOWED_RECIPIENTS` | Previews only: the only addresses that may receive real email. |
| `E2E_MAILBOX_SECRET` | Previews only: protects the test mailbox endpoint. It is ignored in production. |

Cloudinary media (Phase 3) adds these. Without all three, uploads fall back to the old Postgres storage.

| Variable | Notes |
|---|---|
| `CLOUDINARY_CLOUD_NAME` | Not secret (`NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` is also accepted). |
| `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Server-only. The secret signs upload tickets and delivery URLs and never reaches the browser. |
| `CLOUDINARY_FOLDER` | Optional. Defaults to `tnn/preview` or `tnn/production` from `VERCEL_ENV`, so previews never write to production's folder. |

Add these with `vercel env add NAME production` (or `preview <branch>`) and type or pipe the value on standard input; never pass a secret as a command-line argument. Secrets are trimmed, so a trailing newline does no harm.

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

## Staff authentication rollout

Production moves through `STAFF_AUTH_MODE` in three steps. Each step is an environment change plus a redeploy (`vercel redeploy <current production URL> --scope md-sazid9089s-projects`); no code change is needed.

1. **`legacy`.** The current state. Staff tables exist, but the shared-key sign-in is the only one.
2. **`transition`.** Set the staff variables above first. Staff sign-in becomes the default. The shared keys still work at `<private path>?legacy=1`, with content permissions only.
   - The owner runs `pnpm staff:admin bootstrap-owner` (emailed) or adds `--link-file <file>` (local file).
   - The owner then activates the account, sets up Google Authenticator and stores the recovery codes.
   - See [ACCOUNT_RECOVERY_RUNBOOK.md](ACCOUNT_RECOVERY_RUNBOOK.md) for how to load the production values without printing them.
3. **`staff`.** Only after the owner has signed in with their own account and MFA. The shared-key endpoints then return 404. Keep the old key values in the password manager until staff sign-in has run without problems for a while.

## Rollback

- **Staff sign-in:** set `STAFF_AUTH_MODE=legacy` and redeploy. The shared-key sign-in returns at once. Staff accounts and the audit log stay in the database.
  - The last production deployment before Phase 1 is `zippy-carbon-v09j4mq-g4o4n672o-md-sazid9089s-projects.vercel.app` (`main` at `faf731b`).
  - It ignores the `staff_auth` schema, so promoting it is also safe.

- **Application:** run `vercel rollback <previous-production-deployment-url>`, or use Deployments → Promote in the Vercel dashboard.
  - The previous database-backed production deployment is `zippy-carbon-v09j4mq-idi1af9l0-md-sazid9089s-projects.vercel.app`. It uses the same schema, so it is a safe rollback.
  - The static demo frontend, `zippy-carbon-v09j4mq-reu4iuzp2-md-sazid9089s-projects.vercel.app`, does not use the database, so it is a last resort that is always safe.
- **Database:** migrations only add tables. The staff migration only creates the separate `staff_auth` schema; its down migration drops that schema and nothing else.
  - To recover data, restore the `production` branch from the backup branch, or use point-in-time restore. See [DATABASE_OPERATIONS.md](DATABASE_OPERATIONS.md).
- **Code:** revert the merge commit on `main` and push.
