# Phase 1 architecture: staff authentication and security

Status: implemented and verified on the `feature/phase-1-auth-security` preview. The code and the additive migration are also in production, but production stays in `legacy` mode (shared keys) until the owner enrolls. See `PHASE_1_IMPLEMENTATION_REPORT.md`.

## 1. Goal

Replace the two shared keys with individual staff accounts, while keeping a newsroom-wide Staff Access Key as the first gate:

```
Private newsroom URL → Staff Access Key → email + password → Google Authenticator (when required) → role-scoped console
```

## 2. Decision: build on vetted primitives instead of Better Auth

The brief prefers Better Auth unless it has demonstrated incompatibilities. We checked its documentation against the brief's requirements:

| Requirement in the brief | Better Auth (documented behaviour) | Consequence |
|---|---|---|
| Recovery codes stored as one-way digests | Two-factor plugin stores backup codes **encrypted** (reversible); no one-way option is documented | Fails a hard requirement |
| 30-minute idle timeout, separate from the 8-hour lifetime | One `expiresIn` with sliding `updateAge`; no separate idle limit | Would need a custom layer around every session read |
| Revoke every session after a password reset | `revokeSessionsOnPasswordReset` exists but **defaults to false** | Configurable; not a blocker on its own |
| Staff Access Key required on **every** sign-in endpoint, including direct API calls | Mounts a large `/api/auth/*` surface (sign-in, magic link, OTP, social and others) | Every endpoint would need a gate hook; easy to miss one |
| One migration system, no tool that can drop another subsystem's tables | Brings its own schema/migration CLI alongside Payload's | Two migration authorities on one database |
| Exactly one staff authentication system after migration | Payload also ships its own auth | Three auth systems for a while |

Better Auth does provide TOTP replay protection, hashed verification identifiers, `disableSignUp` and freshness checks. Because the first row fails outright and three others need custom work anyway, we used a small, auditable layer on maintained libraries instead. **No cryptographic primitive is implemented here.**

| Concern | Library (maintained, open source) |
|---|---|
| Random tokens, SHA-256, HMAC-SHA-256, AES-256-GCM, constant-time compare | Node.js `node:crypto` |
| Password hashing | `@node-rs/argon2` 2.2: Argon2id with OWASP parameters (m = 19 MiB, t = 2, p = 1) |
| TOTP (RFC 6238) and otpauth URIs | `otpauth` 9.6 |
| QR codes | `qrcode` 1.5, rendered as server-side SVG |
| Breached-password check | Have I Been Pwned range API: k-anonymity, only 5 hex characters of SHA-1 leave the server, padded responses |
| Email | Resend REST API via `fetch` (no SDK dependency) |

Payload's own auth is not enabled for staff. The legacy key code remains only until `STAFF_AUTH_MODE=staff`, then answers 404. After cut-over there is exactly one authority: `src/staff`.

## 3. Data model

All tables live in a separate Postgres schema, `staff_auth`, created by an additive Payload migration (`src/migrations/20261212_000000_staff_auth.ts`). Payload manages only `public`, and runs with `push: false`, so no schema-sync tool can touch or drop these tables. The migration changes nothing in existing content tables.

| Table | Holds | Secrets stored as |
|---|---|---|
| `users` | email (lower-case, unique), name, role, status, MFA flags | Argon2id hash; TOTP secret AES-256-GCM-encrypted, bound to the user id |
| `access_keys` | Staff Access Keys, expiry, rotation lineage | HMAC-SHA-256 digest with `STAFF_KEY_PEPPER` |
| `gate_grants` | 5-minute single-use grants after a correct key | SHA-256 of a 256-bit token |
| `challenges` | MFA or enrollment step between password and session | SHA-256 of a 256-bit token |
| `sessions` | Revocable sessions, last activity, freshness | SHA-256 of a 256-bit token |
| `recovery_codes` | Ten per user, used flag | HMAC digest bound to the user id |
| `tokens` | Reset (15 min) and invitation (72 h; owner bootstrap 24 h) links | SHA-256 of a 256-bit token |
| `rate_limits` | Fixed-window counters | Buckets named by keyed digest of IP or account |
| `settings` | Newsroom-wide "require MFA for everyone" | — |
| `security_events` | Append-only audit trail | Allow-listed, non-secret metadata only |
| `email_outbox` | Preview-only test transport | Pruned after a day; never used in production |

A trigger keeps `security_events` append-only: no UPDATE, no TRUNCATE, and no DELETE of rows younger than 365 days.

## 4. Request flow

1. **Gate.** `POST {private}/api/auth/gate` with the key. The key is normalised, digested and looked up. On success the server sets `tnn_gate`: HttpOnly, Secure, SameSite=Strict, path limited to `{private}/api/auth`, 5 minutes. The grant authorises nothing except the next two endpoints.
2. **Password.** `POST …/signin`. Inside one transaction the grant row is locked `FOR UPDATE` and its attempt counter checked (5 maximum). Argon2id always runs, against a dummy hash for unknown accounts. Errors are generic. On success the grant is consumed and the server either:
   - opens an `mfa` challenge (TOTP enrolled);
   - opens an `enroll` challenge (MFA required but not set up); or
   - creates the session (MFA optional and not enrolled).
3. **MFA.** `POST …/mfa` with a TOTP or recovery code (5 attempts per challenge).
   - A TOTP code's time step is recorded with `UPDATE … WHERE totp_last_step < $step`, so a code can never be accepted twice, even by concurrent requests.
   - A recovery code is consumed with `UPDATE … WHERE used_at IS NULL RETURNING`.
4. **Enrollment.** `enroll-start` returns the QR SVG and the manual key, and stores the secret encrypted as pending. `enroll-confirm` verifies a code, activates the secret, issues ten recovery codes (shown once) and creates the session.
5. **Session.** Cookie `tnn_staff_session` holds a random token, scoped to the private path, HttpOnly, Secure, SameSite=Strict, with no remember-me. Every request re-reads the row; there is no signed-cookie cache. The limits:
   - 8 hours absolute;
   - 30 minutes idle (status polls do not count as activity);
   - 5 minutes freshness for sensitive actions;
   - suspension, revocation, password reset, role change and key revocation take effect on the next request;
   - a database error fails closed.

## 5. Authorisation

`src/staff/rbac.ts` is the single policy table. It denies anything not listed.

| Area | Journalist | Editor | Super Admin |
|---|---|---|---|
| Read newsroom content | own and assigned stories | all | all |
| Create and edit stories | own/assigned drafts; status draft or ready only | all, any status | all, any status |
| Publish, schedule, delete | — | ✓ | ✓ |
| Assign stories | — | ✓ | ✓ |
| Upload media | ✓ | ✓ | ✓ |
| Edit or delete media; taxonomy; homepage; queue; analytics; activity | — | ✓ | ✓ |
| Advertising campaigns, site settings | — | — | ✓ |
| Staff, invitations, roles, MFA resets, Staff Access Keys, audit log | — | — | ✓ (needs a fresh session) |
| MFA | optional (can be required per account or for all staff) | mandatory | mandatory |

Where each rule is enforced:

- **Content API.** Every method in `/api/content` is checked against the policy before argument validation. Journalist reads are filtered to their own stories; writes never are, so the diff-based persistence cannot mistake filtering for deletion. `ownerId` and `assignees` always come from the server.
- **Console pages.** Each page calls `requirePage()`. Navigation hides what the role cannot use, but the server still checks every call.
- **Payload Local API.** It bypasses access control by default. Only the newsroom service calls it, and only after the policy check.
- **Invariants.** The last active Super Admin cannot be demoted, suspended or archived, and nobody can suspend or archive themselves. The last active key cannot be revoked; rotate it instead.

## 6. Recovery

- **Forgot password** (needs a gate grant). The response is the same whether or not the account exists, and the email is sent after the response.
  - Per-account cooldown of 3 per hour; earlier links are revoked.
  - The link is `AUTH_ORIGIN/staff-account/reset#token=…`. `AUTH_ORIGIN` is configured, never taken from the Host header.
  - The token sits in the URL fragment, so it never reaches a server log or a Referer header. The page strips it from the address bar and redeems it only on an explicit POST, so a mail scanner that opens the link cannot use it.
- **Reset.** Applies the full password policy and revokes every session. It does not log the user in, does not touch MFA, and never reactivates suspended or archived accounts.
- **Lost authenticator.** Sign in with a recovery code, then move to a new phone from My Account. If the codes are lost too, a Super Admin resets MFA; this needs a reason, is audited and emails the user.
- **Owner lost everything.** `payload run scripts/staff-admin.ts recover-owner --email … --reason …`. This is an offline command needing database credentials; there is no public endpoint, master password or hidden route. It clears MFA, revokes sessions and emails a 15-minute reset link. See `ACCOUNT_RECOVERY_RUNBOOK.md`.

## 7. Email

`src/staff/email.ts` has three transports:

| Transport | Use |
|---|---|
| `resend` | Production. Verified senders on `auth.nextnews.online`; open and click tracking off for the domain; Idempotency-Key; 3 attempts with backoff |
| `test` | Preview only; refused in production. Writes to `email_outbox`, read by the test mailbox endpoint behind `E2E_MAILBOX_SECRET` |
| `disabled` | Nothing is sent; every attempt is audited |

Outside production, real delivery is limited to `EMAIL_ALLOWED_RECIPIENTS`.

## 8. Rate limiting

All counters are Postgres fixed windows with atomic upserts.

- **Count first, refund on success.** Attempts are counted before verification, so a burst of parallel guesses cannot slip under a limit. Successful attempts are refunded, so a busy office behind one IP is never locked out by its own sign-ins.
- **Windows expire,** so there is no permanent lockout.
- **Limits** (failures per window):

| What | Limit |
|---|---|
| Staff Access Key | 10 per IP per 15 min |
| Password | 20 per IP and 10 per account per 15 min; also 5 per grant |
| MFA code | 5 per challenge |
| Public token endpoints | 30 per IP per 15 min |

## 9. Rollout modes (`STAFF_AUTH_MODE`)

| Mode | Shared keys | Staff sign-in | Use |
|---|---|---|---|
| `legacy` (default when unset) | ✓ | — (staff tables exist but are unused) | Current production |
| `transition` | ✓ via `?legacy=1`, content permissions only (never staff, keys or audit) | ✓ | Owner enrollment window |
| `staff` | 404 | ✓ | Final state |

Rollback is an environment change (`STAFF_AUTH_MODE=legacy`) plus a redeploy. The migration is additive, so older deployments keep working against the migrated database.

## 10. Configuration

All values are server-only; none use `NEXT_PUBLIC_`. Missing or malformed values disable staff sign-in rather than weakening it.

| Variable | Purpose |
|---|---|
| `STAFF_AUTH_MODE` | `legacy`, `transition` or `staff` |
| `STAFF_KEY_PEPPER` | 32+ characters; HMAC key for access keys, recovery codes and rate-limit buckets |
| `MFA_ENCRYPTION_KEY` | 32 random bytes, base64; AES-256-GCM key for TOTP secrets |
| `AUTH_ORIGIN` | `https://` origin used in emailed links (previews fall back to Vercel's `VERCEL_BRANCH_URL`) |
| `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, `AUTH_EMAIL_INVITE_FROM`, `AUTH_EMAIL_REPLY_TO` | Email |
| `EMAIL_TRANSPORT` | `resend`, `test` (non-production only) or `disabled` |
| `EMAIL_ALLOWED_RECIPIENTS` | Preview allow-list for real email |
| `E2E_MAILBOX_SECRET` | Preview test mailbox |
| `OWNER_EMAIL` | Default address for `bootstrap-owner` |

Preview and production use different values for every secret. Values are trimmed when read: a trailing CR or newline from a Windows env file would otherwise silently change every keyed digest.

## 11. Known limitations

- Email to a real inbox needs the owner to create a Resend account and add DNS records at Hostinger. Until then, production cannot send invitations or reset links. The offline `--link-file` option covers owner activation and recovery.
- `after()` email sending is best-effort; failures are audited (`email.failed`), not retried in a queue. That suits a free tier with a single newsroom.
- The access-key gate is defence in depth, not a substitute for individual credentials. It is shared, so rotate it when staff leave.
