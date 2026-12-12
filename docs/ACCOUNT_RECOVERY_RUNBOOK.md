# Account recovery runbook

For the people who run The Next News newsroom. Each section starts with the situation, then the steps. Pick the first one that fits.

General rules:

- Nobody, including a Super Admin, can see a staff member's password, authenticator secret or recovery codes.
- Never send a password, authenticator code, recovery code, Staff Access Key or account link by chat, ticket or email, and never paste one into an AI assistant.
- Every action below is written to the audit log (**Security & Audit**).

---

## 1. "I forgot my password"

Who acts: the staff member.

1. Open the private newsroom address, enter the Staff Access Key and choose **Forgot password?**
2. Enter your work email and choose **Send reset link**. The answer is the same whether or not the address has an account.
3. Open the email from `The Next News Security <security@auth.nextnews.online>`. The link works for **15 minutes**, works **once**, and can be opened on any device; it does not reveal the private newsroom address.
4. Choose a new password: at least 15 characters, and not a common or breached one. A short sentence works well.
5. Sign in again. A reset signs out every session, does not sign you in, and leaves two-step verification unchanged, so you still need your authenticator or a recovery code.

If no email arrives:
- Check spam.
- Wait a few minutes; each account can request **3 links an hour**, and each new link cancels the previous one.
- Then ask a Super Admin to send you one from **Staff → Manage → Send password reset link** (section 4).

## 2. "I lost my phone / my authenticator app" (I still have recovery codes)

Who acts: the staff member.

1. Sign in with your email and password. At **Two-step verification**, choose **Use a recovery code** and enter one of your ten codes. Each code works once.
2. Go to **My Account → Two-step verification → Move to a new phone**, scan the new QR code and confirm with a code from the new device.
3. In **My Account**, choose **Generate new recovery codes**. The old ones stop working. Store the new set in a password manager.
4. If you think someone else has your old phone, choose **Sign out other sessions**, then change your password.

## 3. "I lost my authenticator AND my recovery codes"

Who acts: a Super Admin, for any other staff member.

1. Confirm the request through a channel other than the one it arrived on, for example a phone call to a known number.
2. **Staff →** the person's row **→ Manage → Reset two-step verification**. Give a reason (it goes into the audit log). The console asks for your password and authenticator code again if your session is not fresh.
3. This removes their authenticator and recovery codes, signs out all their sessions and emails them a notice. Editors and Super Admins will have to set up a new authenticator at their next sign-in.
4. The person signs in with email and password and enrolls a new device.

If **you** are the only Super Admin and this happened to you, go to section 5.

## 4. A staff member is locked out by repeated failures

Failed attempts are counted in 15-minute windows and the windows expire, so nobody is locked out permanently.

| What failed | Wait for |
|---|---|
| Staff Access Key (10 per IP) | up to 15 minutes |
| Password (10 per account, 20 per IP) | up to 15 minutes |
| A sign-in step (5 tries per step) | Start again from the Staff Access Key |

A Super Admin can also choose **Staff → Manage → Send password reset link** for the person. The person still sets their own password; the administrator never sees it.

## 5. Emergency: the only Super Admin lost authenticator and recovery codes

Who acts: someone with production database access and the production environment values, normally the owner (technicalteam.nextnews@gmail.com). There is no public recovery endpoint, master password or hidden route. Recovery is an offline command that needs database credentials, and it is fully audited.

1. On a trusted computer with the project checked out, get the production environment values into the shell **without printing them**. For example, `vercel env pull` into a git-ignored file, then load it. You need `DATABASE_URL`, `STAFF_KEY_PEPPER`, `MFA_ENCRYPTION_KEY`, `AUTH_ORIGIN`, `STAFF_AUTH_MODE` and the email variables.
2. Run:

   ```sh
   pnpm staff:admin recover-owner --email technicalteam.nextnews@gmail.com --reason "lost phone and recovery codes" --link-file ./owner-reset.txt
   ```

   - With email configured, leave out `--link-file` and the reset link is emailed to the owner instead.
   - The command:
     - clears two-step verification for that Super Admin only;
     - signs out all their sessions;
     - cancels earlier reset links;
     - creates a single-use reset link valid for 15 minutes;
     - records an `owner.recovery` audit event with the reason.
3. Open `owner-reset.txt` yourself, use the link, set a new password, then **delete the file**.
4. Sign in. You will be asked to set up Google Authenticator again and given ten new recovery codes. Store them in a password manager.
5. In **Security & Audit**, check that the `owner.recovery` event is the only unexpected entry.

The command refuses accounts that are not active Super Admins. It never reactivates suspended or archived accounts.

## 6. Every Staff Access Key was revoked or lost

Who acts: someone with production database access, as in section 5.

```sh
pnpm staff:admin create-key --name "Emergency key 2026-12"
```

The key is printed once. Put it straight into the password manager, then sign in and rotate it from **Access Keys** so the printed value stops working.

## 7. Suspected compromise of an account

1. Super Admin: in **Staff → Manage** for the person, choose **Sign out everywhere**. If you suspect more than a session, also choose **Suspend**.
2. If the Staff Access Key may have leaked, use **Access Keys → Rotate**, then share the new key with staff through the password manager.
3. Check **Security & Audit** for the person's recent sign-ins and changes.
4. To restore access, reactivate the account and send a reset link. Suspension, sign-out and rotation all take effect on the next request; no cached session survives them.

## 8. Roll back to the shared-key sign-in (whole newsroom)

This is only for a serious defect in staff sign-in. Do it with the hosting dashboard or the Vercel CLI.

1. Set the production environment variable `STAFF_AUTH_MODE=legacy`, then redeploy the current production deployment.
2. The original two-key sign-in returns, using the existing `ADMIN_ACCESS_KEY` and `ADMIN_SUPER_KEY` values. Staff accounts and the audit log stay in the database, untouched.
3. To return to staff sign-in, set `STAFF_AUTH_MODE=staff` and redeploy.

See `DEPLOYMENT_GUIDE.md` for rolling back to an earlier deployment.
