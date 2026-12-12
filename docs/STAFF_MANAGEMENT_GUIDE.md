# Staff management guide

For Super Admins of The Next News newsroom console. Everything here is under **Staff**, **Access Keys** and **Security & Audit**, which only Super Admins can see.

Sensitive actions (inviting, changing roles, suspending, resetting two-step verification, managing keys) need a **fresh** session: if you signed in more than 5 minutes ago, the console asks for your password and authenticator code again. Every action is written to the audit log.

## Roles

| Role | Can do | Two-step verification |
|---|---|---|
| **Journalist** | Write and edit own (or assigned) stories while they are drafts or ready for review. Upload images. Cannot publish, delete or see other people's drafts. | Optional unless you require it |
| **Editor** | Everything in the newsroom: all stories, publishing, scheduling, assignments, media, categories, homepage, queue, analytics. | Mandatory |
| **Super Admin** | Everything an Editor can do, plus advertising, site settings, staff, Staff Access Keys and the audit log. | Mandatory |

Give each person the lowest role that lets them work. Keep at least two Super Admins once the newsroom has more than one trusted administrator. The console will not let you suspend, archive or demote the last active Super Admin, or yourself.

## Inviting someone

1. **Staff → Invite staff.** Enter their name, work email and role, and optionally a department or "Require two-step verification" for a Journalist.
2. They receive an email from `The Next News <newsroom@auth.nextnews.online>`. The link works once and expires after **72 hours**.
3. On the invitation page they choose a password and enter the **Staff Access Key**. Give them the key separately, for example through the shared password manager. Never put it in the same email or message as the invitation.
4. Editors and Super Admins set up Google Authenticator straight away and receive ten recovery codes.

The role and email come only from the invitation stored on the server; the invitee cannot change them. If the email doesn't arrive, use **Manage → Resend invitation**. This cancels the old link. **Cancel invitation** withdraws it entirely.

## Changing an account

Open **Staff →** the person's row **→ Manage**.

| Action | Effect |
|---|---|
| **Change role** | Applies on their next request. All their sessions are signed out so the new permissions start cleanly. |
| **Require two-step verification** | For a Journalist: they must enroll at their next sign-in. |
| **Send password reset link** | Emails a 15-minute single-use link. You never see or set their password. |
| **Sign out everywhere** | Ends all their sessions immediately. |
| **Reset two-step verification** | For a lost phone *and* lost recovery codes. Needs a reason; signs them out; emails them. Confirm the request by phone first. |
| **Suspend / Reactivate** | Suspended accounts cannot sign in and are signed out at once. Reactivating does not change their password. |
| **Archive permanently** | For people who have left. Archived accounts cannot be reactivated or reset. Their stories and history stay. |

To require two-step verification for **everyone**, turn on the switch at the top of **Staff**. Journalists who have not enrolled will be asked to at their next sign-in.

## Staff Access Keys

The Staff Access Key is a shared first gate in front of the sign-in form. It keeps automated attacks away from staff passwords, but it is not an identity: every person still needs their own account.

- **Access Keys → Create key.** The key is shown **once**. Copy it into the password manager straight away; the server keeps only a keyed digest.
- **Rotate.** Use it on a schedule (every few months) or whenever someone leaves. The new key is shown once and the old one stops working immediately. People who are already signed in stay signed in.
- **Revoke.** Only for a key that was exposed. This also signs out everyone who signed in with it. You cannot revoke the last active key; rotate it instead.
- An expiry date is optional.

## When someone leaves

1. **Manage → Suspend** on their last day, or **Archive permanently** once their work is handed over.
2. **Access Keys → Rotate**, then share the new key with the remaining staff.
3. Check **Security & Audit** for their recent activity, if needed.

## The audit log

**Security & Audit** lists sign-ins, failures, lockouts, account changes, key changes, recovery actions and email delivery. It never contains passwords, keys, tokens, authenticator secrets or recovery codes, and IP addresses are shortened. The log is append-only: nobody can edit it, and entries cannot be deleted for at least a year.

What to watch for:
- Bursts of `gate.rejected`, `signin.failure` or `gate.limited`/`signin.limited`.
- `mfa.reset` or `owner.recovery` that nobody asked for.
- Sign-ins at unusual times.

## Related

- `AUTHENTICATION_GUIDE.md`: signing in, two-step verification and passwords, for all staff.
- `ACCOUNT_RECOVERY_RUNBOOK.md`: forgotten passwords, lost phones and emergency owner recovery.
