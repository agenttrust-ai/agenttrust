# Pilot requests: deleting one on request (manual, during the pilot)

During the pilot there is no delete button in `/admin`. When someone asks us
to delete their pilot request, follow this procedure by hand. Retention runs
on its own: requests are deleted 365 days after the last submission, and
daily funnel totals after 400 days. This document is only for deletions that
someone asks for.

This file is public. Never add an applicant's name, email, company, website
or request ID to it, to a commit, to an issue or to any log. Use the
placeholders exactly as written.

## Who may do this

- Only someone with **admin** access to both the AgentTrust admin area
  (`/admin`, with two-factor authentication) and the Supabase dashboard (with
  two-factor authentication on the dashboard account).
- Reviewers and viewers must hand the request to an admin.

## 1. Confirm the requester's authority

Act only on a request that comes from the email address stored on the
application.

- If the request arrived from a different address, reply asking them to send
  it from the address they used on the form. Do not confirm or deny that a
  request exists until then.
- Keep the confirmation email thread in the support mailbox until step 5.

## 2. Find the request ID (in `/admin`, not in SQL)

1. Open `/admin/applications` and find the candidate request by company,
   website and date.
2. Open it. On the detail page, use **Reveal email** to confirm it matches the
   requester's address. The reveal is recorded in the admin audit log.
3. Copy the request ID from the page URL:
   `/admin/applications/<APPLICATION_ID>`. It is a UUID.

Do not search for the person by email in the Supabase SQL Editor. Its query
history is saved, so the email would be kept there. Only the UUID goes into
SQL.

## 3. Check what will be removed (read-only)

In the Supabase SQL Editor, replace `<APPLICATION_ID>` and run the query
below. It returns counts only, never personal data.

```sql
select
  (select count(*) from public.pilot_applications where id = '<APPLICATION_ID>'::uuid) as applications,
  (select count(*) from public.pilot_application_reviews where application_id = '<APPLICATION_ID>'::uuid) as reviews;
```

Expect `applications = 1` and `reviews` = 0 or 1. If `applications` is 0,
stop: the ID is wrong, or the request was already deleted, for example by
retention.

## 4. Delete, and record the deletion, in one statement

Replace both placeholders:

- `<APPLICATION_ID>`: the UUID from step 2.
- `<ADMIN_USER_ID>`: your own user ID, from Supabase **Authentication →
  Users**.

Then run the statement below. A single statement is atomic, so either both
the deletion and its audit entry happen, or neither does.

```sql
with target as (
  select id from public.pilot_applications where id = '<APPLICATION_ID>'::uuid
), removed as (
  delete from public.pilot_applications a
  using target
  where a.id = target.id
  returning a.id
), logged as (
  insert into public.admin_audit_log (actor_id, actor_role, action, target_type, target_id, details)
  select '<ADMIN_USER_ID>'::uuid, 'admin', 'application.deleted_on_request', 'application', removed.id::text,
         '{"method": "manual_sql"}'::jsonb
  from removed
  returning id
)
select (select count(*) from removed) as applications_deleted,
       (select count(*) from logged) as audit_entries;
```

Expect `applications_deleted = 1` and `audit_entries = 1`.

**What happens to the review record.** `pilot_application_reviews.application_id`
references `pilot_applications.id` with `ON DELETE CASCADE`. The review row
(contact status, internal notes and the four signal timestamps) is deleted by
the database in the same statement. You don't need a separate delete.

If you work in `psql` instead of the SQL Editor, you can pass the ID as a
variable (`\set app_id '...'`) and use `:'app_id'` in place of the quoted
placeholder.

## 5. Verify

```sql
select
  (select count(*) from public.pilot_applications where id = '<APPLICATION_ID>'::uuid) as applications_left,
  (select count(*) from public.pilot_application_reviews where application_id = '<APPLICATION_ID>'::uuid) as reviews_left,
  (select count(*) from public.admin_audit_log
     where target_id = '<APPLICATION_ID>' and action = 'application.deleted_on_request') as deletion_logged;
```

Expect `0, 0, 1`. The request no longer appears in `/admin/applications`.

## 6. Other places that need separate handling

| Where | Contains | What to do |
| --- | --- | --- |
| `pilot_application_reviews` | status, notes, signals | Deleted automatically by `ON DELETE CASCADE` (step 4). |
| `admin_audit_log` | the request's UUID and non-personal details, such as field names, note length or signal names | Kept: the table is append-only by design. After deletion the UUID points to nothing and identifies no one. |
| `pilot_funnel_daily` | daily totals only | Nothing: no person is identifiable. |
| `anonymous_rate_limits` | per-minute counts keyed by an IP hash with a daily-rotating key | Nothing: no link to the request, and deleted automatically after about a day. |
| Support mailbox | the email exchange with the requester | After confirming the deletion to them, delete the thread, then empty it from Trash. |
| Notes outside the database (for example a private tracking sheet) | anything copied there | Remove the entry. |
| Encrypted local database backups | the request, if the backup was taken after it was submitted | Backups are not edited. If a backup is ever restored, repeat steps 3–5 for every request deleted since that backup was taken. Keep that list of request UUIDs privately, outside the repository. |
| Vercel runtime logs | the submitted values, only if saving the request failed: the database error is logged with its query parameters | They expire on Vercel's log retention. Check them if a save failure happened around the submission time. |
| Supabase Postgres logs | the submitted values, only if a statement carrying them failed | They expire on Supabase's log retention. |

## 7. Reply

Tell the requester, from the support mailbox, that their request has been
deleted. Do not include anything beyond what they sent you.
