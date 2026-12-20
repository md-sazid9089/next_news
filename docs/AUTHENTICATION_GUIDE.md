# Signing in to The Next News newsroom

For everyone who works in the newsroom console: journalists, editors and administrators.

## What you need

- **The private newsroom address.** Your administrator gives you this. Don't post it publicly.
- **The Staff Access Key.** It is shared by the newsroom and given to you separately, ideally through the password manager. It changes from time to time.
- **Your own email and password.** Nobody else knows your password, including administrators.
- **Google Authenticator** (or any authenticator app) on your phone. Required for Editors and Super Admins; Journalists use it when the newsroom requires it.

## Signing in

1. Open the private newsroom address.
2. **Staff Access Key** → enter the key → **Continue**. You have 5 minutes for the next step.
3. **Your account** → email and password → **Sign in**.
4. **Two-step verification** → the 6-digit code from your authenticator app → **Verify**.
   - If you don't have your phone, choose **Use a recovery code** instead.
5. You arrive at the dashboard. You only see the sections your role can use.

You stay signed in for up to **48 hours** from sign-in, across reloads and browser restarts, with no inactivity timeout. The console warns you 5 minutes before the session ends; unsaved article changes are kept in that browser tab, and signing in again returns you to the page you were on. Before sensitive changes, the console may ask for your password (and code) again. Always use **Sign out** on shared computers. There is no "remember me".

## Accepting an invitation

1. Open the invitation email from `The Next News <newsroom@auth.nextnews.online>`. The link works once and expires after 72 hours.
2. Choose your password (see below) and enter the Staff Access Key your administrator gave you.
3. If your role needs two-step verification:
   - scan the QR code with Google Authenticator, or type the setup key shown under it;
   - enter the 6-digit code to confirm.
4. You receive **ten recovery codes**. Store them in your password manager, or print them and keep them somewhere safe. Each works once, and they are your way in if you lose your phone. Tick the confirmation box to continue.

## Choosing a password

- At least **15 characters**, up to 128. Every character counts; nothing is cut off.
- Spaces, punctuation, any language and emoji are all fine. There are no rules about mixing character types.
- The console refuses passwords that are common, are based on your name, your email or the newsroom’s name, repeat a short pattern, or appear in known data breaches. The breach check sends only the first 5 characters of a one-way fingerprint; your password never leaves the server.
- A sentence of four or five unrelated words is easy to remember and strong. A password manager is better still.
- Use this password only for the newsroom.

## Managing your account

Go to **My Account**:

- **Change password.** Signs out your other sessions.
- **Move to a new phone.** Scan a new QR code; the old device stops working.
- **Generate new recovery codes.** The old set stops working at once.
- **Turn off two-step verification.** Only possible for Journalists, and only when the newsroom doesn't require it.
- **Sessions.** See where you are signed in, sign out a single session, or choose **Sign out other sessions**.

You get an email when your password changes, your two-step verification changes or a recovery code is used. If you didn't do it, tell a Super Admin straight away.

## Problems

| Problem | What to do |
|---|---|
| "That Staff Access Key was not accepted" | The key may have been rotated. Ask your administrator for the current key. After several wrong tries, wait up to 15 minutes. |
| "Email or password is incorrect" | Check for typos and Caps Lock. Use **Forgot password?** on the account step. |
| Code not accepted | Make sure your phone's clock is set automatically. Each code works once, so wait for the next one. |
| Lost phone | Use a recovery code, then **My Account → Move to a new phone**. |
| Lost phone and recovery codes | Ask a Super Admin to reset your two-step verification. |
| Signed out unexpectedly | Inactivity (30 min), the 8-hour limit, or an administrator ended your sessions. Sign in again. |

More detail is in `ACCOUNT_RECOVERY_RUNBOOK.md`.

## Security emails

Security emails come only from `security@auth.nextnews.online` (password resets and notices) and `newsroom@auth.nextnews.online` (invitations). Links point to `https://www.nextnews.online/staff-account/…`. We never ask for your password, codes or the Staff Access Key by email or chat.
