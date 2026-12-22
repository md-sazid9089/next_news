# Rollback

The database is shared by the old and the new host and no migration is part of the move, so going back never needs a data restore.

## A bad deployment on Hostinger

1. A failed build changes nothing: the previous deployment stays online. Read the build log under Deployments; the preflight lines name the variable or migration at fault.
2. A deployment that built but misbehaves: in hPanel, open Deployments and redeploy the last good commit, or revert the commit on the deployed branch and let it deploy.
3. A wrong variable: hPanel keeps no history. Restore the value from the password manager, then redeploy.

Before each change, note the deployed commit and the names of the variables.

## Staging, as it was before this work

Branch `main`, commit `b85e9ec`, Node 22.x, root `./`, automatic deployment on, seven variables. To return: select `main` again, remove `TNN_DEPLOY_ENV`, redeploy. `TNN_ADMIN_PATH` can stay.

## Production after the domain has moved

The Vercel project is kept until the owner decides otherwise.

1. Make sure the Vercel project is active again (it was paused in December 2026) and its last production deployment opens on its `vercel.app` address.
2. In Hostinger DNS, restore the previous records for `@` and `www`, saved before the change. Do not touch the records of `auth.nextnews.online`: they belong to email.
3. Wait for the previous TTL to pass, then check `/`, `/bn`, one article in each language, and the newsroom sign-in.
4. Stories published meanwhile are in the shared database and appear on Vercel too.

Lower the TTL of both records to 300 seconds a day before the move, so that this takes minutes.

## Sign-in fails after a move

Compare `STAFF_KEY_PEPPER`, `MFA_ENCRYPTION_KEY`, `STAFF_AUTH_MODE` and `TNN_ADMIN_PATH` with the original values. Do not reset accounts and do not run the owner-recovery command: with the right values, existing keys, passwords and authenticators work unchanged.
