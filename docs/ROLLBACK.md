# Rollback

The database is shared by the old and the new host and no migration is part of the move, so going back never needs a data restore.

## A bad deployment on Hostinger

1. A failed build changes nothing: the previous deployment stays online. Read the build log under Deployments; the preflight lines name the variable or migration at fault.
2. A deployment that built but misbehaves: in hPanel, open Deployments, press **Roll back**, and choose the last good deployment. It takes effect in seconds and clears the CDN cache. Then revert the commit on the deployed branch, or the next push brings the fault back.
3. A wrong variable: hPanel keeps no history. Restore the value from the password manager, then redeploy.

Rehearsed on staging on 22 December 2026: rolled back one deployment and forward again. Each switch was in place within 10 seconds, and all 55 health requests sent during it answered 200, the slowest in 3.4 seconds.

A rollback restores code, not variables or data. The first production deployment has nothing earlier to return to; until a second one exists, deploy commit `44252e4` again.

Before each change, note the deployed commit and the names of the variables.

## Staging, as it was before this work

Branch `main`, commit `b85e9ec`, Node 22.x, root `./`, automatic deployment on, seven variables. To return: select `main` again, remove `TNN_DEPLOY_ENV`, redeploy. `TNN_ADMIN_PATH` can stay.

## Production data

- **Restore point in Neon:** use the project's point-in-time restore. The length of its history has to be confirmed in the Neon console.
- **Independent copy:** a read-only copy of all 24 tables (580 rows) was taken on 22 December 2026 into `.backups/` on the owner's computer, outside Git. It holds account data, so never share it. Its checksums were verified. On the same day the whole copy was restored into an empty in-memory Postgres on the owner's computer: all five migrations ran, all 24 tables loaded with their constraints active (13 of 13 foreign keys of the sign-in tables valid), and the contents were identical (`public.records` in a different row order). The stored authenticator secrets of the three enrolled staff opened with the production `MFA_ENCRYPTION_KEY`, so the copy is usable only together with that key and `STAFF_KEY_PEPPER`. Keep both in the password manager.
- Never restore over the live branch first. Restore into a new Neon branch, check it, then point `DATABASE_URL` at it.

## Production after the domain has moved

The Vercel project is kept until the owner decides otherwise.

1. Make sure the Vercel project is active again (it was paused in December 2026) and its last production deployment opens on its `vercel.app` address.
2. In Hostinger DNS, restore the previous records for `@` and `www`, saved before the change. Do not touch the records of `auth.nextnews.online`: they belong to email.
3. Wait for the previous TTL to pass, then check `/`, `/bn`, one article in each language, and the newsroom sign-in.
4. Stories published meanwhile are in the shared database and appear on Vercel too.

Lower the TTL of both records to 300 seconds a day before the move, so that this takes minutes.

## Sign-in fails after a move

Compare `STAFF_KEY_PEPPER`, `MFA_ENCRYPTION_KEY`, `STAFF_AUTH_MODE` and `TNN_ADMIN_PATH` with the original values. Do not reset accounts and do not run the owner-recovery command: with the right values, existing keys, passwords and authenticators work unchanged.
