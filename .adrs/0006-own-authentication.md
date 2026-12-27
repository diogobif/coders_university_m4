# ADR 0006: Our Own Authentication on the Supabase Database

Status: Accepted

## Context

`.docs/ARCHITECTURE.md` listed both Supabase Auth and bcrypt. The product needs confirmation and reset links in its own emails, and one active session per user (`.specs/004-sign-up.md` to `007`). The user decided to use Supabase only as a Postgres database.

## Decision

- `apps/api` handles accounts, passwords, email tokens, and sessions. Supabase Auth is turned off in `supabase/config.jsonc`, and `@supabase/supabase-js` is removed.
- Passwords are hashed with bcrypt at a cost of 12. They have 8 to 72 characters with a letter and a number; the maximum counts bytes, because bcrypt ignores the rest.
- Email tokens are 32 random bytes and expire after 1 hour. Only their SHA-256 hash is stored.
- Sign-up gives the same answer whether or not the email has an account. Its owner is told by email.
- The latest sign-up replaces an unconfirmed one. A confirmed account is never changed.
- Sign-ups are limited to 3 per email and 10 per IP address each hour, counted in Postgres. The IP address is read from proxy headers only for the number of proxies in `TRUST_PROXY_HOPS`.

## Consequences

- We control every flow and email, and we have to build, test, and maintain the security rules ourselves.
- `TRUST_PROXY_HOPS` must be set correctly when hosting is chosen. If it is too low, all visitors share one limit; if it is too high, visitors can fake their address.
- Someone can use up the attempts for another person's email for an hour.
- Sign-up attempts hold email and IP addresses for about an hour, until a later sign-up deletes them.
