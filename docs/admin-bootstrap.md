# Admin accounts: first admin, adding, removing, and responding to a compromise

The admin area (`/admin`) is for the people who run AgentTrust. It is
separate from the vendor dashboard (`/dashboard`).

This repository is public. **Never write real account emails, user IDs,
names or vendor details into it** — not in this file, not in commits, not in
`CHECKPOINTS.md`. Every value below is a placeholder.

## How access works

- An admin signs in with an ordinary, personal AgentTrust account. Each
  person has their own; accounts are never shared. A vendor test account is
  never an admin account.
- Access comes only from a row in `admin_members` (role `viewer`,
  `reviewer` or `admin`). Signing up never creates one, and no screen or API
  in the app can grant one.
- Every admin page and action checks, on every request: a valid session,
  an active (not revoked) membership with the required role, a password
  sign-in within the last 12 hours, and a second factor (TOTP) in the
  session. Anything else gets a 404, the sign-in-again page, or the
  two-factor page.
- Every change an admin makes, and every time an admin views a full email
  address, is recorded in `admin_audit_log`, which can't be edited or
  cleared.

## Before the first admin

1. The database migrations `0014_add_admin_members` (and, for status and
   notes, `0015_*`) are applied to production — each with its own approval.
2. The code that uses them is deployed — with its own approval.
3. Multi-factor authentication is on for your **Supabase dashboard**
   account too, since the dashboard can read every table.

## Making the first admin (one-time, by hand)

Requires explicit approval: it changes production data.

1. Create the account through the normal sign-up page, with the email you
   will use only for administering AgentTrust. Confirm the email.
2. In the Supabase dashboard, open **Authentication → Users**, find that
   account and copy its user ID (a UUID).
3. In the Supabase **SQL Editor**, run:

   ```sql
   insert into public.admin_members (user_id, role)
   values ('<USER_ID>', 'admin');
   ```

4. Sign in on the site with that account, open `/admin`, and set up two-factor
   authentication with an authenticator app when asked.

## Adding another admin, reviewer or viewer

Same as above, with the role they need — the lowest that lets them do the
job (`viewer` reads; `reviewer` also changes contact status and notes;
`admin` also sees full emails and records commercial signals). Fill in
`granted_by` with your own user ID:

```sql
insert into public.admin_members (user_id, role, granted_by)
values ('<USER_ID>', '<ROLE>', '<YOUR_USER_ID>');
```

## Removing someone (takes effect on their next request)

```sql
update public.admin_members
set revoked_at = now(), revoked_by = '<YOUR_USER_ID>'
where user_id = '<USER_ID>' and revoked_at is null;
```

Revoked rows are kept as a record. To give access back, insert a new grant
after removing the revoked row (requires approval like any production change).

## If an admin account may be compromised

1. Revoke it with the statement above — immediately; it's effective on the
   next request.
2. In the Supabase dashboard, sign the user out of all sessions
   (Authentication → Users → the user → sign out / revoke sessions).
3. Have the owner reset their password, then remove and re-enroll their
   authenticator factor.
4. Review `admin_audit_log` for the account's recent actions:

   ```sql
   select occurred_at, action, target_type, target_id, details
   from public.admin_audit_log
   where actor_id = '<USER_ID>'
   order by occurred_at desc
   limit 200;
   ```

5. Only after that, grant access again if it's still needed.

## Password resets

The site has no reset page yet. Send a recovery email from the Supabase
dashboard (Authentication → Users → the user → send password recovery).
A new password does not remove the second factor: the next admin session
still needs a code.
