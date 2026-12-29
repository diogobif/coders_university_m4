# Supabase Auth — Implementation Plan

Source spec: `.specs/010-supabase-auth.md`
Status: Approved

## Objective

Move accounts, passwords, and email links to Supabase Auth, without any change that users can notice.

## Success Criteria

- The acceptance criteria in the spec are met.
- The existing tests of the endpoints and pages still pass. Only their setup changes, where it depends on how accounts are stored.
- `bun run test` and `bun run test:e2e` pass without Docker, Supabase, or an internet connection.

## Scope

- In: everything under "In" in the spec.
- Out (non-goals): changes to pages, sessions, limits, and email texts, and the hosted Supabase project.

## Decisions & Assumptions

- **Calls:** an `IdentityProvider` port in the `auth` slice. `SupabaseIdentityProvider` calls Supabase Auth with `fetch`, the existing secret key, and a 10-second timeout, as storage does. No new library. `test` uses a fake that behaves as in the tests recorded in the spec.
- **Checking a reset link early:** Supabase uses up a token when it checks it, but the page checks the link before it shows the form. The API therefore looks for the token in `auth.users`, read only, through its database connection. Setting the password still goes through Supabase, which decides. This depends on a Supabase table that could change; if it does, only the early check breaks, and a test against local Supabase shows it.
- **Hiding who has an account:** a refused sign-in, and the account step of a sign-up, always take at least 500 ms, because Supabase answers faster for unknown emails. A successful sign-in is not slowed down.
- **Sign-up:** under a lock for the email, create the account, or for an unconfirmed one create a link (which stops the earlier link), change the password, and create the final link. Then save the profile. The lock prevents two people who sign up with one email from ending with one's link and the other's password.
- **Confirmation:** Supabase uses up the token, and then the API starts the session. If starting it fails, the account is confirmed and the user signs in with the password.
- **Password reset:** Supabase uses up the token, the API changes the password, and then it ends every session. If changing the password fails, the user asks for a new link.
- **Sign-in during a reset:** `app.users` gets a `password_version` that increases at each reset. A session starts only if the version is the one read before the password was checked. This replaces the comparison of password hashes.
- **Supabase's own sessions:** checking a password or link creates one. The API ends it in the background and never stores or returns its tokens.
- **Profile:** `app.users` loses `password_hash` and `confirmed_at`, and its id refers to `auth.users` with `on delete cascade`. The migration needs an empty `app.users`, which is the case.
- **Test database:** PGlite has no `auth` schema, so the test helper creates a minimal `auth.users` before the migrations. The fake identity provider adds its accounts there.
- **Settings:** `supabase/config.jsonc` turns Auth on, public sign-up off, and email confirmation on, and sets a minimum length. Its limits are raised so that ours are reached first. No new environment variable.
- **Errors:** a new `503 auth_unavailable` when Supabase Auth cannot be reached, and the attempt does not count.
- **ADR:** `0013-supabase-auth.md` replaces ADR 0006 and keeps its limits. ADR 0006 is marked as superseded.

## Architecture Impact

- Domain slice(s): `auth` in `apps/api`. `files` and `apps/app` do not change.
- Shared module changes: the database schema and the error filter.
- Data model: `app.users` as above; `app.email_tokens` and its type are dropped.
- API and UI contracts: unchanged, except for the new 503.
- Libraries: `bcrypt` and `@types/bcrypt` are removed.

## Implementation Slices

Each slice starts with failing tests, and the whole suite passes at its end.

1. Identity provider
   - Changes: the port, the Supabase and fake providers, the 503 error, and the settings.
   - Acceptance criteria: every answer recorded in the spec is understood; failures reveal no email, password, token, or key.
   - Tests: unit with recorded answers; the same contract test for the fake.
2. Accounts, sign-up, and confirmation
   - Changes: the migration, the profile, sign-up, confirmation, and the test helpers.
   - Acceptance criteria: new, unconfirmed, and confirmed emails behave as today; a failure halfway can be repeated.
   - Tests: the existing Supertest files, plus a failure between account and profile.
3. Sign-in
   - Changes: sign-in, the minimum time, and `password_version`.
   - Acceptance criteria: same answers and limits; unknown and known emails take as long; an unavailable Supabase does not count as an attempt.
   - Tests: unit and Supertest.
4. Password reset
   - Changes: the request, the early check, and the new password.
   - Acceptance criteria: checking does not use up the link; a reset ends every session; a sign-in with the old password cannot slip through.
   - Tests: the existing Supertest files.
5. Removal, documentation, and local check
   - Changes: remove `bcrypt`, the email token code, and unused helpers; ADR 0013; the documents.
   - Acceptance criteria: every flow works against local Supabase, including simultaneous sign-ups, deleting an account, files, and direct sign-up being refused.
   - Tests: a temporary script that is not committed.

## Validation

- Automated checks from `.docs/QA.md`: `code:fix`, `format`, `lint`, `check-types`, `test`, `test:e2e` (the API files in small groups, because the full command is slow on this machine), and `build`.
- Manual QA steps (by the user, with the Mailtrap values filled in):
  1. Run `bun run infra:up`, `bun run db:migrate`, and `bun run dev`.
  2. Sign up, open the link from the Mailtrap Sandbox, and find the account under Authentication in Supabase Studio.
  3. Sign in on a second browser and check that the first one is signed out.
  4. Reset the password, and check that only the new one works.

## Risks & Open Questions

- Supabase stores the token of an email link as it appears in the link, while we stored only a hash — someone who can read the database could use an open link for up to 1 hour. The `auth` schema is not exposed.
- Sign-up makes up to four calls to Supabase — measured locally in milliseconds, slower when hosted.
- Sign-in depends on Supabase Auth being available — signed-in users are not affected.
- The hosted project needs the same settings and IP forwarding before the first deployment — recorded in the ADR.
- Open questions: none.

## Changes During Implementation

- **Letter rule:** Supabase counts only a-z as letters and would refuse passwords that we accept, such as `пароль123`. Its rule stays off, and the API checks.
- **72 bytes:** Supabase accepts a longer password when the first 72 bytes match, so the API refuses it before asking.
- **Reset order:** sessions end and `password_version` increases in one transaction, and the password changes last. If a step fails, the sessions and the password stay as they were.
- **Fake accounts:** the fake keeps accounts in memory only. A trigger in the test database adds their rows to `auth.users`, because PGlite cannot use a second connection during the sign-up transaction.
