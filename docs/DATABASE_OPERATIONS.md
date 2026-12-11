# Database operations

## Topology
- **Neon project:** `next_news` (`little-mode-52928393`), region `aws-ap-southeast-1`, PostgreSQL 18.
  - It has two branches, `production` and `preview`, each with database `neondb` and role `neondb_owner`.
- **Local:** Docker Compose `db` service, PostgreSQL 17 (`tnn_dev`). The local values are in `compose.yaml` and are for local development only.

## Connections
- **Runtime:** uses the pooled URL (PgBouncer, `-pooler` host).
  - The `pg` pool allows at most 3 connections per function instance.
  - Connect timeout is 20 seconds and idle timeout is 30 seconds.
  - On Vercel the pool is registered with `attachDatabasePool`.
- **TLS:** `sslmode=require` in the URL is upgraded to `verify-full`, so the certificate and host name are both verified ([src/payload.config.ts](../src/payload.config.ts)).
- **Migrations:** use the direct URL (`DATABASE_URL_UNPOOLED`), because PgBouncer's transaction mode does not support session state.

## Schema
Migration `20261210_180601_initial` ([src/migrations](../src/migrations)) creates 10 tables:
- `records`, with a unique `key` and indexes on `kind`
- `media_files`
- Payload's own tables: `payload_migrations`, `payload_kv`, `payload_locked_documents(_rels)` and `payload_preferences(_rels)`
- Payload's default `users` and `users_sessions` tables. They are empty and unused, because no Payload HTTP or admin routes are mounted.

| `records.kind` | Content |
|---|---|
| `article` | `AdminArticle` JSON, with an independent `en` and `bn` version each |
| `media`, `category`, `tag`, `campaign`, `activity` | Newsroom lists |
| `doc` | `doc:settings`, `doc:homepage` (draft layout), `doc:homepage-live` (published layout) |
| `auth-event`, `auth-failure` | Sign-in audit log, and failure counters keyed by a hashed IP |

## Concurrency
- Every newsroom write, and every sign-in attempt, runs in one transaction that first takes `pg_advisory_xact_lock(7406211)`.
- The lock is released automatically when the transaction commits or rolls back, so a crashed request cannot leave it held.
- An article save is rejected with 409 if the stored `updatedAt` differs from the copy the editor started from.

## Migrations and seed
```bash
pnpm db:migrate                    # payload migrate (pass DATABASE_URL=<direct url>)
pnpm db:setup                      # migrate, then seed only if empty
pnpm payload migrate:create <name> # after changing src/cms/collections.ts
```

## Verification results (11 December 2026)
| Check | Preview | Production |
|---|---|---|
| Migration `20261210_180601_initial` | applied | see PRODUCTION_READINESS_REPORT |
| Seed | 102 articles (95 EN and 95 BN published), 38 media, 10 categories, 15 tags, 7 campaigns, 10 activity entries, 3 docs | see PRODUCTION_READINESS_REPORT |
| Seed re-run | "already has content; nothing to seed" | — |
| Seed duration over the direct URL | 44 s, using batched inserts | — |

## Backup and recovery
- Neon keeps point-in-time history within the plan's restore window.
- Before each release, create a branch from `production` (see DEPLOYMENT_GUIDE). It costs nothing to create because branches are copy-on-write.
- **To restore:** use the Neon console (Branches → production → Restore) and pick the backup branch or a timestamp. You can also query the backup branch directly through its own connection string.
- **Logical export:** `pg_dump "<direct url>" > backup.sql`.

## Credentials
- `neondb_owner` was rotated on both branches on 11 December 2026, after the earlier password was exposed. The old password now fails with `password authentication failed`.
- To rotate again:
  1. Run `neon roles reset-password neondb_owner --project-id little-mode-52928393 --branch <branch> > /dev/null`.
  2. Run `neon connection-string <branch> [--pooled]` to get the new URLs.
  3. Update the matching Vercel variables and redeploy.
