# ADR 0013: Supabase Auth Behind Our API

Status: Accepted

Replaces ADR 0006.

## Context

ADR 0006 chose our own authentication. The user decided to move accounts, passwords, and email links to Supabase Auth (`.specs/010-supabase-auth.md`), without any change for users: our own emails, one active session per user, and the same limits.

## Decision

- Supabase Auth keeps accounts, passwords, and confirmation status, and creates and checks the tokens in email links. Only `apps/api` calls it, with `fetch`, the secret key, and a 10-second timeout, through the `IdentityProvider` port. `test` keeps accounts in memory.
- The API keeps its own sessions (ADR 0010) and sends every email (ADR 0008). It ends the session that Supabase starts when a password or link is checked, and never returns its tokens.
- `app.users` is a profile: the Supabase account id, names, and email. Deleting the account deletes the profile, sessions, and file records, but not the stored files.
- Direct sign-up is off, because it would skip our limits.
- Passwords have 8 to 72 characters with a letter and a number, checked by the API. The maximum counts bytes: Supabase ignores the rest, so the API refuses a longer password at sign-in too. The letter rule of Supabase stays off, because it accepts only a-z.
- The limits stay the same, as rows in `app.attempts` with their values in `attempt-limits.ts`: 3 sign-ups and 3 password resets per email and 10 per IP address each hour, and 5 failed sign-ins per email and 20 per IP address in 15 minutes. An attempt is recorded before the work starts, so that simultaneous requests cannot pass the limit, and removed when Supabase or the email provider fails.
- No answer reveals whether an email has an account. A refused sign-in, and the account step of a sign-up, take at least 500 ms, because Supabase answers faster for an unknown email.
- Sign-ups with the same email run one after the other. The latest one replaces an unconfirmed account and stops its earlier link. A confirmed account is never changed.
- A password reset increases `password_version`, ends the user's sessions, and changes the password in Supabase, in one database transaction. A sign-in that checked the old password cannot start a session afterwards.
- Supabase can check a reset token only by using it up. To check a link before showing the form, the API reads `auth.users`. It never writes there.

## Consequences

- A maintained service handles passwords and tokens, and other ways to sign in are easier to add.
- Signing up, signing in, and resetting a password need Supabase Auth. If it is unavailable, they answer `503 auth_unavailable`. Users who are signed in are not affected.
- Blocking a user in Supabase stops new sign-ins, but does not end an open session.
- A change of email, which does not exist yet, must update both Supabase and `app.users`.
- The early check of a reset link depends on a table of Supabase. If that table changes, the reset page refuses valid links until the check is updated. Test it when Supabase is upgraded.
- Supabase stores the token of a link as it appears in the link. Someone who can read the database could use an open link for up to 1 hour.
- A sign-up or reset holds a database connection while it waits for Supabase, for up to 10 seconds per call.
- If a password reset fails after its link was checked, the user needs a new link.
- Before the first deployment, the hosted project needs the settings in the `auth` part of `supabase/config.jsonc`: sign-up off, email confirmation on, 8 characters, no letter rule, and links that expire after 1 hour. Its limits count per IP address and see all users at the address of the API, so raise them or turn on IP forwarding.
- `TRUST_PROXY_HOPS` must be set correctly when hosting is chosen. If it is too low, all visitors share one limit; if it is too high, visitors can fake their address.
- Someone can use up the attempts for another person's email: for an hour in sign-up, and for 15 minutes at a time in sign-in.
- Attempts hold email and IP addresses until a later attempt of the same kind deletes the ones outside its time window.
