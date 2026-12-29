# ADR 0006: Our Own Authentication on the Supabase Database

Status: Superseded by ADR 0013

## Context

`.docs/ARCHITECTURE.md` listed both Supabase Auth and bcrypt. The product needs confirmation and reset links in its own emails, and one active session per user (`.specs/004-sign-up.md` to `007`). The user decided to use Supabase only as a Postgres database.

## Decision

- `apps/api` handles accounts, passwords, email tokens, and sessions. Supabase Auth is turned off in `supabase/config.jsonc`, and `@supabase/supabase-js` is removed.
- Passwords are hashed with bcrypt at a cost of 12. They have 8 to 72 characters with a letter and a number; the maximum counts bytes, because bcrypt ignores the rest.
- Email tokens are 32 random bytes and expire after 1 hour. Only their SHA-256 hash is stored.
- Sign-up gives the same answer whether or not the email has an account. Its owner is told by email.
- The latest sign-up replaces an unconfirmed one. A confirmed account is never changed.
- Sign-ups are limited to 3 per email and 10 per IP address each hour, counted in Postgres. The IP address is read from proxy headers only for the number of proxies in `TRUST_PROXY_HOPS`.
- Sign-in allows 5 failures per email and 20 per IP address in 15 minutes. The attempt is recorded before the password is checked, so that simultaneous guesses cannot pass the limit, and removed when the password was correct. A successful sign-in clears the failures of its email.
- Sign-in gives the same answer for an unknown email and a wrong password. For an unknown email it compares with a fixed hash of the same cost, so that the response time is similar. Only the correct password reveals that an account is not confirmed.
- Every kind of attempt is a row in `app.attempts` with its own limits in `attempt-limits.ts`.

## Consequences

- We control every flow and email, and we have to build, test, and maintain the security rules ourselves.
- `TRUST_PROXY_HOPS` must be set correctly when hosting is chosen. If it is too low, all visitors share one limit; if it is too high, visitors can fake their address.
- Someone can use up the attempts for another person's email: for an hour in sign-up, and for 15 minutes at a time in sign-in.
- Attempts hold email and IP addresses until a later attempt of the same kind deletes the ones outside its time window.
