# Sign In and Sign Out — Implementation Plan

Source spec: `.specs/006-sign-in.md`
Status: Approved

## Objective

Let confirmed users sign in and out, with only the latest sign-in active and protection against password guessing.

## Success Criteria

- The acceptance criteria in the spec are met.
- There is one implementation for sessions and one for limiting attempts.
- `bun run test` and `bun run test:e2e` pass without Docker or an internet connection.

## Scope

- In: everything under "In" in the spec.
- Out (non-goals): password reset and its link, "remember me", device lists, external login, and two-step verification.

## Decisions & Assumptions

This plan builds on the sessions, guard, `@Public()`, and `/app` layout of `005-confirm-account`. Check them in the code first.

- **Attempts:** a table `app.attempts` with a `kind` text column, typed in TypeScript as `sign_up` or `sign_in`, replaces `sign_up_attempts`. Limits and time windows are set per kind in code. Keep the locking of the current implementation.
- **Migrations:** create the new table and drop the old one in two separate `db:generate` runs. In one run, `drizzle-kit` asks whether the table was renamed, and that question cannot be answered here.
- **Counting:** record the attempt before checking the password, so that simultaneous guesses cannot pass the limit. Remove it when the password was correct. A successful sign-in also clears the email's other `sign_in` attempts.
- **Equal timing:** for an unknown email, compare against a fixed bcrypt hash of the same cost. A password over 72 bytes always fails, because bcrypt would ignore the rest.
- **Replaced sessions:** the guard answers 401 `session_replaced` when the session ended as `replaced`, and `not_signed_in` otherwise. Every 401 for a cookie that gives no access also clears it, so the explanation appears once.
- **Sign-out** is public, so it also works with an expired session. It ends the session as `signed_out`, clears the cookie, and answers 204.
- **Messages on the sign-in page** use a `notice` search parameter that accepts only known values, starting with `signed-out-elsewhere`.
- **No new ADR.** Add the sign-in limits to `.adrs/0006-own-authentication.md`.

## Architecture Impact

- Domain slice(s): `auth` in both apps.
- Data model: `attempts` replaces `sign_up_attempts`.
- API:
  - `POST /api/v1/auth/sign-in` `{email, password}` → 200 `{"status":"signed_in"}` with the cookie; 400 validation; 401 `invalid_credentials`; 403 `account_not_confirmed`; 429 `too_many_attempts`
  - `POST /api/v1/auth/sign-out` → 204
- UI: `/auth/sign-in`, a sign-out button in the `/app` layout, and links between sign-in and sign-up.

## Implementation Slices

Each slice starts with failing tests.

1. Shared attempts
   - Changes: the table, two migrations, and one repository for every kind; sign-up uses it.
   - Acceptance criteria: sign-up limits work as before, and kinds do not affect each other.
   - Tests: the existing sign-up tests unchanged; integration on PGlite for windows and kinds.
2. Sign-in endpoint
   - Changes: password comparison, the use case, schema, and controller.
   - Acceptance criteria: right, wrong, unknown, unconfirmed, and blocked cases; a failure keeps the current session.
   - Tests: unit for the use case; Supertest for every status, equal answers for unknown and wrong, and nothing sensitive in logs or responses.
3. Sign-out and replaced sessions
   - Changes: the sign-out use case and endpoint, and the two 401 codes with cookie clearing.
   - Acceptance criteria: the old cookie gives no access; the second device replaces the first, and other users are not affected.
   - Tests: Supertest with two cookie jars, an expired session, and no session.
4. Sign-in page
   - Changes: the page, its route, and the notice. Move `TextField` out of `sign-up-form.tsx`, since this is its second use. Send visitors from `/app/*` here, and link the two pages.
   - Acceptance criteria: errors by field, wrong credentials, unconfirmed with a link, 429, unreachable API, and password manager attributes (`username`, `current-password`).
   - Tests: Vitest for each state; Playwright for sign-in, keyboard use, and three widths.
5. Leaving the private area
   - Changes: the sign-out button, clearing cached queries, and checking the session again when the window regains focus or the browser restores the page from its back/forward cache. A 401 from any private request leads to the sign-in page.
   - Acceptance criteria: the back button shows no private content, and the first device sees the explanation once.
   - Tests: Playwright with two browser contexts, and for the back button after sign-out.

## Validation

- Automated checks from `.docs/QA.md`: `code:fix`, `format`, `lint`, `types:check`, `test`, `test:e2e`, and `build`.
- Manual QA steps (by the user, with local Supabase):
  1. Sign in with two different browsers, reload the first, and check that it returns to sign-in with the explanation.
  2. Sign out, press the browser's back button, and check that nothing private appears.
  3. Enter a wrong password five times, then the correct one, and check that it is refused.

## Risks & Open Questions

- PGlite has one connection, so simultaneous guesses are covered by the locks and checked once by hand on local Supabase.
- Dropping `sign_up_attempts` resets sign-up limits once when it is deployed — acceptable, as rows live for an hour.
- Open questions: none.
