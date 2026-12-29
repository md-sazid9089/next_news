# Deployment checklist

Background and variable meanings: [HOSTINGER_MIGRATION.md](HOSTINGER_MIGRATION.md). Going back: [ROLLBACK.md](ROLLBACK.md).

## Every deployment

- [ ] The `CI` and `Node server tests` workflows passed on the commit. Never override a failed check.
- [ ] New migrations, if any, were applied to the target database with `pnpm db:migrate`.
- [ ] After deploying, the build log shows `Preflight: stage …, strict.` without an `ERROR` line.
- [ ] `/api/health` answers `{"status":"ok","database":"ok"}`.
- [ ] `/`, `/bn`, one article in each language and the newsroom sign-in open.
- [ ] Runtime logs show no new errors.

## Staging (temporary Hostinger address)

- [ ] `TNN_DEPLOY_ENV=preview`, and the other variables come from the preview template.
- [ ] `DATABASE_URL` points at the Neon project `next-news-preview`. Confirm before any test that writes.
- [ ] Pages carry `noindex` and `/robots.txt` blocks everyone.
- [ ] Write tests use test stories only, and remove them.

## Production move

Each step marked **owner** needs the owner's approval or hands.

Preparation, no effect on readers:

1. **Owner:** approve merging the migration branch into `main`.
2. **Owner:** create the production site on Hostinger, or approve turning the staging site into production. A separate site keeps staging available. Both fit the current plan.
3. **Owner:** enter the production variables in hPanel from the values stored for the current production deployment. `STAFF_KEY_PEPPER` and `MFA_ENCRYPTION_KEY` must be the original values.
4. Deploy `main`. The build stops if a required variable or migration is missing.
5. On the temporary address: check pages in both languages, search, photos and `/api/health`. The production database is live, so do not create test stories.
6. **Owner:** sign in to the newsroom on the temporary address with the existing Staff Access Key, password and authenticator. Do not change content.
7. Save the current DNS records of `@` and `www`, and lower their TTL to 300 seconds a day ahead.

Switch:

8. **Owner:** approve the DNS change and the time.
9. Connect `www.nextnews.online` and `nextnews.online` to the same Hostinger site. Leave every record of `auth.nextnews.online` and all MX and TXT records as they are.
10. Wait for the SSL certificate of both names.

Checks after the switch:

- [ ] `https://nextnews.online/news` answers 308 to `https://www.nextnews.online/news`.
- [ ] Canonical links, `/sitemap.xml` and `/news-sitemap.xml` use `https://www.nextnews.online`.
- [ ] `/robots.txt` allows `*` and `facebookexternalhit`, and an article has no `noindex`. Facebook's [Sharing Debugger](https://developers.facebook.com/tools/debug/) must show 200 for an article: a robots.txt block appears there as 403 although the server answers 200. On the temporary address Hostinger's CDN answers it instead.
- [ ] The owner can sign in, and a small edit to a published story appears on the site within seconds.
- [ ] "Forgot password" delivers an email.
- [ ] The Statistics page counts new visits.
- [ ] CPU, memory and process graphs stay well under the plan's limits for the first day.

Afterwards keep the Vercel project for at least two weeks as the way back. On 22 December 2026 it was disabled (402), so it only helps once reactivated. Removing it is the owner's decision.
