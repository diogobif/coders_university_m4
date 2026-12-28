# Confirm Account — Implementation Plan

Source spec: `.specs/005-confirm-account.md`
Status: Approved

## Objective

Let a new user confirm their account from the email link and arrive signed in at a private home page. This adds the sessions and the private area that every later feature relies on.

## Success Criteria

- The acceptance criteria in the spec are met.
- Every endpoint is private unless it is marked as public.
- `bun run test` and `bun run test:e2e` pass without Docker or an internet connection.

## Scope

- In: everything under "In" in the spec.
- Out (non-goals): sign-in, sign-out, the message on a replaced device, password reset, and navigation.

## Decisions & Assumptions

Sessions (ADR `0010-cookie-sessions.md`):

- Table `app.sessions`: id, user, unique token hash, created at, expires at, ended at, end reason (`replaced`, `signed_out`, `password_reset`). A partial unique index on the user where `ended_at is null` allows one active session.
- The token is 32 random bytes, and only its SHA-256 hash is stored, as for email tokens. Share the code in the domain layer instead of copying it.
- Starting a session runs in one transaction: lock the user's row, end the active session as `replaced`, delete the user's sessions older than 30 days, and insert the new one. It must be callable inside another transaction, because confirming and starting the session succeed or fail together.
- Expiry is 7 days from the last use and at most 30 days from the start. It is extended at most once an hour, so most requests only read. The cookie is sent again when it is extended.
- Cookie: `HttpOnly`, `SameSite=Lax`, `Path=/`, no `Domain`, and an expiry that matches the session. In production it is `Secure` and named `__Host-session`; elsewhere it is `session`. Reading it needs a few lines of code, not a library.

API rules:

- A global guard requires an active session, and a `@Public()` decorator opts out. Health, sign-up, and confirm-account are public. The guard gives controllers the current user and session.
- Requests that change data are refused with 403 when `Origin` is not the origin of `WEB_URL`. Without an `Origin` header, they are refused only when `Sec-Fetch-Site` is present and is not `same-origin` or `none`. Tools that are not browsers send neither.
- API responses have `Cache-Control: no-store`.

Confirmation:

- The token is deleted with one `DELETE ... RETURNING` that checks purpose and expiry, so it works once even with simultaneous requests. Used, expired, and changed tokens therefore give the same answer.
- The confirmation token travels in the request body, never in an API address.

Web app:

- The router receives the `QueryClient` as context. The `/app` layout route checks the session in `beforeLoad`, before anything private is rendered. A 401 redirects; any other failure shows an error with a retry, not a redirect.
- Pages for visitors check the session too, but still open when the check fails for another reason.

## Architecture Impact

- Domain slice(s): `auth` in both apps, and a new `home` module in the web app.
- Shared module changes: the origin check and cache header in the API; a GET helper in `apps/app/src/modules/shared/api.ts`.
- API:
  - `POST /api/v1/auth/confirm-account` `{token}` → 200 `{"status":"confirmed"}` with the cookie; 400 `invalid_link` for every bad or missing token
  - `GET /api/v1/auth/session` → 200 `{"user":{"firstName","lastName","email"}}`; 401 `not_signed_in`
- UI: `/auth/confirm-account`, `/app`, `/` redirects to `/app`.

## Implementation Slices

Each slice starts with failing tests.

1. Sessions
   - Changes: table and migration, the session token, starting, reading, and extending a session.
   - Acceptance criteria: one active session per user, the 7 and 30 day limits, the hourly extension, and the kept end reason.
   - Tests: unit for the limits; integration on PGlite, including the database refusing a second active session.
2. Private by default
   - Changes: the guard, `@Public()`, the cookie, the session endpoint, the origin check, and the cache header.
   - Acceptance criteria: 401 without an active session, an unmarked endpoint is private, and requests from another site are refused.
   - Tests: Supertest for valid, expired, ended, and missing cookies, each origin case, and cookie flags in production and elsewhere.
3. Confirmation endpoint
   - Changes: the use case, controller, and repository.
   - Acceptance criteria: a valid token confirms, starts a session, and sets the cookie; every bad token answers `invalid_link` and changes nothing.
   - Tests: Supertest for valid, used, expired, changed, and missing tokens, and for no token in responses or logs.
4. Private area
   - Changes: router context, the `/app` layout and home page with "Welcome, <first name>", the `/` redirect, and the check on visitor pages.
   - Acceptance criteria: no private content without a session; reloading keeps the user signed in; signed-in users leave `/auth/sign-up`.
   - Tests: Vitest for each route with 200, 401, and network failure.
5. Confirmation page
   - Changes: the page and its route. Read the token once, remove it from the address, and keep it in memory. Update the tests that expect "Page not found" here.
   - Acceptance criteria: button, loading, and error states, with focus and announcements like `check-your-email.tsx`.
   - Tests: Vitest for each state; Playwright from sign-up through the email link to `/app`, a reused link, keyboard use, and three widths.
   - The browser test API must use the real test address as `WEB_URL`; it is `http://web.test` now, and the origin check would refuse the browser.
6. Documentation
   - Changes: ADR 0010, `.docs/ARCHITECTURE.md`, and `.docs/DEVELOPMENT.md` (private by default, `@Public()`, the origin check, and opening the app at the address in `WEB_URL`).

## Validation

- Automated checks from `.docs/QA.md`: `code:fix`, `format`, `lint`, `types:check`, `test`, `test:e2e`, and `build`.
- Manual QA steps (by the user, with local Supabase and Mailtrap):
  1. Run `bun run db:migrate` and `bun run dev`, then sign up.
  2. Open the link in the email, press the button, and check that `/app` greets you by name.
  3. Reload, then close and reopen the browser, and check that you are still signed in.
  4. Open the same link again, press the button, and check that it is rejected.
  5. Open `/app` in a private window and check that it leads to the sign-up page.

## Risks & Open Questions

- PGlite has one connection, so simultaneous session starts are proven by the database index and the row lock, and checked once by hand on local Supabase.
- Opening the app at `127.0.0.1` when `WEB_URL` says `localhost` is refused by the origin check — documented.
- Open questions: none.
