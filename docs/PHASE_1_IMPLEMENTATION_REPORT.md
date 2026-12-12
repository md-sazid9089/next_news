# Phase 1 implementation report: staff authentication and security

Date: 12 December 2026 · Branch: `feature/phase-1-auth-security`

## 1. Status

**READY FOR OWNER ACTIVATION.**

The system is built, deployed and verified end to end on the preview in `staff` mode. Production runs the same code in `legacy` mode (shared keys) and is healthy. The one remaining step is the mandatory owner checkpoint: the owner personally creates a password, sets up Google Authenticator and stores the recovery codes. Production must not switch to staff-only sign-in before that, so it has not been switched.

| Measure | Value |
|---|---|
| Completion | About 90%. Everything except the owner activation steps and the email domain, which need the owner's accounts. |
| Readiness | 9/10 for activation. Production email delivery is the gap (P1). |

## 2. What was built

The sign-in order:

```
Private newsroom URL → Staff Access Key → email + password → Google Authenticator (when required) → role-scoped console
```

| Area | Delivered |
|---|---|
| Gate | Staff Access Keys with 130-bit entropy, shown once, stored as an HMAC digest. Single-use, 5-minute grants in an HttpOnly cookie, required by every sign-in endpoint. Rotate, revoke and expire. The last key is protected. |
| Accounts | Invitation-only. Email and password with Argon2id. 15–128 characters with no truncation. Common, personal, repetitive and breached passwords (HIBP k-anonymity) are refused. |
| MFA | TOTP (issuer "The Next News"), mandatory for Super Admins and Editors, optional or required for Journalists, and a "require for all" switch. Replay-safe. Ten one-way-hashed recovery codes. |
| Recovery | Forgot password: generic answer, 256-bit 15-minute single-use link in the URL fragment, safe against link scanners. Reset revokes sessions and keeps MFA. Super Admins can reset MFA, with a reason. Offline `recover-owner` command. |
| Sessions | Database-backed and revocable. 8 h absolute, 30 min idle, 5 min freshness for sensitive actions. No remember-me. Fails closed. |
| RBAC | Deny-by-default policy table enforced on every content method and console page. Journalist ownership is enforced on the server. The last Super Admin is protected. |
| Audit | Append-only (database trigger), allow-listed metadata, never secrets. |
| Rollout | `STAFF_AUTH_MODE`: `legacy` → `transition` → `staff`. Rollback is one environment variable. |

Design and dependency choices are in [PHASE_1_ARCHITECTURE.md](PHASE_1_ARCHITECTURE.md). Better Auth was not used because it stores backup codes reversibly and has no separate idle timeout.
- New runtime dependencies: `@node-rs/argon2`, `otpauth`, `qrcode`.
- The database change is one additive migration creating the separate `staff_auth` schema.

## 3. Email (Resend / Hostinger)

| Item | Status |
|---|---|
| Code | Done. Resend REST transport, senders `security@` / `newsroom@auth.nextnews.online`, reply-to the technical team, Idempotency-Key, retries, no tracking links. |
| Preview | `EMAIL_TRANSPORT=test`: an isolated outbox read by the tests. No real email is sent to anyone. |
| Resend account and `auth.nextnews.online` DNS | **Not done: needs the owner.** Creating an account and changing DNS at Hostinger need the owner's logins. No real delivery has been claimed. |
| Production | `EMAIL_TRANSPORT` unset, so email is disabled and attempts are audited. Owner activation can use `link-file=…` instead. |

## 4. Verification

| Check | Result (12 Dec 2026) |
|---|---|
| Unit tests (`pnpm test:unit`) | 28/28 passed (including Phase 2 RBAC and Phase 3 Cloudinary signing) |
| Typecheck and lint | Clean |
| Staff-auth Playwright on preview (earlier session) | 22 passed, 2 legitimate skips |
| CI end-to-end on PR #5 and #6 | Passed |
| Emergency recovery drill on preview | **Not yet run** |

Resend: the domain `auth.nextnews.online` was added in Resend and its DKIM, SPF (CNAME) and DMARC records are live at Hostinger. The domain is **verified** in Resend. The preview sending key is in Vercel, and a real test email from `security@auth.nextnews.online` was **delivered** to technicalteam.nextnews@gmail.com on 12 Dec (Resend events: sent, delivered). The production key is still to be added.

## 5. Deployments

| What | ID / URL |
|---|---|
| Production now | `oaot0u3jn`: `main` at `75ed9ad` (PR #6), `legacy` mode, smoke-tested |
| Production before Phase 1 (rollback target) | `g4o4n672o`: `main` at `faf731b` |
| Preview (staff mode) | Branch alias `zippy-carbon-v09j4mq-git-feature-157aba-md-sazid9089s-projects.vercel.app` |

## 6. Migration

`20261212_000000_staff_auth` creates the `staff_auth` schema with 11 tables and the audit trigger. It does not touch content tables.

- **Preview database:** applied by the preview build. Seeded with four test accounts on a test domain, and one test key.
- **Production database:** applied when PR #5 was merged (by the account owner). The schema is empty: no accounts, no keys.
- **Content:** no articles, homepage configurations or advertising content were read for modification or changed.

## 7. Remaining work

| Priority | Item |
|---|---|
| P0 | Owner activation (section 8). Until then production keeps the shared keys. |
| P1 | Resend account and DNS for `auth.nextnews.online` (SPF, DKIM, DMARC; open and click tracking off), then `RESEND_API_KEY` and `EMAIL_TRANSPORT=resend`, so production can send invitations and reset links. |
| P1 | GitHub repository secrets for the preview E2E run: `PREVIEW_ADMIN_PATH`, `PREVIEW_E2E_STAFF_KEY`, `PREVIEW_E2E_STAFF_PASSWORD`, `PREVIEW_E2E_TOTP_SUPER`, `PREVIEW_E2E_TOTP_EDITOR`, `PREVIEW_E2E_MAILBOX_SECRET`. The agent was not permitted to set repository secrets. |
| P2 | Accepted risks listed in [SECURITY_AUDIT.md](SECURITY_AUDIT.md#remaining-risks). |

## 8. Owner activation

Do these yourself. Never paste a password, code, key or link into a chat or an AI assistant.

1. Production variables (distinct from the preview): `STAFF_KEY_PEPPER`, `MFA_ENCRYPTION_KEY`, `AUTH_ORIGIN=https://www.nextnews.online`, `OWNER_EMAIL`. Then set `STAFF_AUTH_MODE=transition` and redeploy.
2. Run `pnpm staff:admin bootstrap-owner link-file=./owner-activation.txt` with the production values loaded, or without `link-file=…` once Resend works. Options are written `name=value`: `payload run` drops `--name value` flags before the script sees them.
3. Open the link, choose your password, set up Google Authenticator and store the ten recovery codes in your password manager. The page shows the first Staff Access Key once; store it too.
4. Sign in through the new flow, then set `STAFF_AUTH_MODE=staff` and redeploy.

Rollback at any point: `STAFF_AUTH_MODE=legacy` and redeploy.

## 9. Cost

$0 added. Everything uses the existing Vercel, Neon and GitHub free tiers and open-source libraries. Resend's free tier (3,000 emails a month) covers the email.
