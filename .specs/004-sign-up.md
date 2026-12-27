# Sign Up

Status: Approved
Source: User request on 2026-12-27, split with `/breakdown-specs` and approved as a list, and refined through an interview on the same day. Original prompt:

> we must implement the authentication flow like bellow:
> -sign-up: users will create their account using name, last name, email, password and repeat password (password and repeat password must match). At the end we should send a confirmation account email with a link for the platform. the email must contain a token that we will use to confirm the account, creating a new session and leading the user to the platform home page.
>
> - sign-in: users will log in on platform using email and password. We should send a new session for each new session and once the user credentials are valid the user should be redirected to the platform home page. There should be only one active session per user, if someone logs in on 2 devices at same time the first session must be logged out.
>
> - forgot my password: users can request a password reset using it´s account email. In case the email exists we will send a email with the link to the reset password page with a link to the reset password page, the link must contain a token that will be validated on the reset password page.
>
> - password reset: in case the user forgot its password and asked for a password reset we should send a reset link by email where the user will type its new password and confirm the new password
>
> All authentication pages are publics and the other ones are private. The authentication pages must be acessible at `/auth/*` and the private ones at `/app/*`.
>
> The pages and endpoints must be kept in en-us (update the documentation about it). The api endpoints must be versioned, for now everything should be `/api/v1/*` and for auth endpoints it is `/api/v1/auth/*`.

## Scope

- **In:**
  - A public page at `/auth/sign-up` with first name, last name, email, password, and repeat password.
  - `POST /api/v1/auth/sign-up`, which saves an unconfirmed account in our database and sends the confirmation email.
  - A second email, sent when the address already has a confirmed account.
  - An `EmailService` with a Mailtrap provider, a Resend provider, and a fake provider for tests.
  - A limit on sign-up attempts.
  - The groundwork this flow needs first: page routing, a "Page not found" page, the `/api/v1` prefix, `GET /api/v1/health`, the local `/api` proxy, the database connection with Drizzle, the first tables, and environment variables.
  - Removal of the Hello World page and endpoint, and of `@supabase/supabase-js`.
  - Documentation of the en-US and URL conventions and of the authentication approach.
- **Out:**
  - Handling the confirmation link and creating a session (`005-confirm-account`).
  - Sign-in and sign-out (`006-sign-in`) and password reset (`007-reset-password`).
  - Google or other external login, two-step verification, and profile editing.
  - A public landing page.
  - Production hosting, and the Resend account and domain.
- **Affected areas:** `apps/api`, `apps/app`, `supabase/` (settings and migrations), root `package.json` and `bun.lock`, `.docs/ARCHITECTURE.md`, `.docs/DEVELOPMENT.md`, `.docs/QA.md`, `README.md` if it mentions anything removed, `.adrs/`, and an example environment file.

## Context

- **Depends on:** None.
- **Current state:** `apps/api` only has `GET /` and `apps/app` only renders "Hello World" at `/`. There is no router, no API call from the web app, no database access in code, and no environment file. `supabase/migrations/` has one migration that does nothing.
- **Architecture:** `.docs/ARCHITECTURE.md` lists Supabase Auth and `@supabase/supabase-js`. This spec replaces both with our own authentication on the Supabase Postgres database, and keeps `bcrypt`. `.adrs/0001-single-app-topology.md` left the way the app calls the API to a future spec; this is that spec. `.adrs/0003-local-infra-separation.md` still applies: `bun run db:migrate` runs `supabase migration up`.
- **Data API:** Supabase can expose tables in the `public` schema through its own HTTP API, so account tables must be blocked from it.
- **bcrypt:** it only uses the first 72 bytes of a password. Accented letters and emoji take more than one byte.
- **UI:** `.docs/DESIGN.md` (light theme only) and `.docs/DESIGN_SYSTEM.md` (shadcn/ui). `apps/app/src/styles.css` has no tokens yet for inputs and error states.
- **Local tools:** Docker is running on the development machine, but the Supabase CLI is not installed, and `supabase start` has not been run in this repository yet.

## Business necessity

Agents and connected data sources (`.docs/BUSINESS.md`) must belong to someone. Accounts are the first step, and a confirmed email address ensures that password resets reach the account's owner. Without this, no user-specific feature can be built.

## Acceptance Criteria

Sign-up:

- [ ] `/auth/sign-up` can be opened without a session and shows the five fields, each with a visible label.
- [ ] Submitting valid data saves an unconfirmed account with the first name, last name, and email, and creates no session. The form is replaced by a "Check your email" message showing the address the user typed.
- [ ] The confirmation email is in en-US, links to `/auth/confirm-account` on the web app with a token, says that the link expires in 1 hour, and says to ignore the email if the reader did not sign up.
- [ ] The form and the API both reject a missing first or last name, one longer than 100 characters, an invalid email, a password with fewer than 8 characters, more than 72 bytes, no letter, or no number, and a repeat password that does not match. The form shows each error next to its field.

Existing accounts:

- [ ] Emails that differ only in letter case or surrounding spaces belong to the same account. The database itself prevents two accounts with the same email, including when two sign-ups arrive at the same time.
- [ ] Signing up with the email of a confirmed account returns the same status, body, and page message as a new sign-up, changes nothing in the account, and sends its owner an email saying that they already have an account.
- [ ] Signing up with the email of an unconfirmed account replaces its name and password, sends a new link, and makes the old token invalid. The replacement happens completely or not at all.
- [ ] The response time does not clearly reveal whether the email has an account: the password is hashed and an email is sent in every case.

Limits and failures:

- [ ] The fourth sign-up for one email, or the eleventh from one IP address, within an hour returns 429, sends no email, and shows "Too many attempts. Try again later." Attempts count whether or not the account exists. Attempts rejected by validation do not count.
- [ ] If the email cannot be sent, the user sees an error and can submit again. The unconfirmed account stays, and the failed attempt does not count toward the limit.
- [ ] If the API cannot be reached, the form shows an error and keeps the names and email.

Security and configuration:

- [ ] The database stores passwords only as bcrypt hashes and email tokens only as hashes. Passwords, tokens, and keys never appear in logs, responses, or the web app's build.
- [ ] Account tables cannot be read or changed through Supabase's data API, and Supabase Auth is turned off in `supabase/config.jsonc`.
- [ ] Outside production, emails go to the Mailtrap Sandbox. In production, they go to Resend. The sign-up code does not reference either provider.
- [ ] The API refuses to start when a required environment variable is missing, and names the variable.

Routing and documentation:

- [ ] Every API endpoint is under `/api/v1`, and authentication endpoints are under `/api/v1/auth`. `GET /api/v1/health` returns 200, and the Hello World endpoint is gone.
- [ ] `/` redirects to `/auth/sign-up`. An unknown address shows a "Page not found" page, including `/auth/confirm-account` until `005-confirm-account` is implemented.
- [ ] `.docs/DEVELOPMENT.md` states that pages, endpoints, and emails are in en-US, and documents the URL conventions. `.docs/ARCHITECTURE.md` describes our own authentication, Drizzle, and the email providers, and no longer lists Supabase Auth or `@supabase/supabase-js`.

Quality:

- [ ] The page works with the keyboard alone, with password managers, and on mobile, tablet, and desktop widths. Screen readers announce errors and the success message.
- [ ] `bun run test` and `bun run test:e2e` pass without Docker, Supabase, Mailtrap, or an internet connection, and the other checks in `.docs/QA.md` pass.
- [ ] The finished flow is run once against local Supabase, including two simultaneous sign-ups with the same email, and one email is confirmed by hand in the Mailtrap Sandbox.

## What to do

1. Add the `/api/v1` prefix, the health endpoint, environment validation, and an example environment file without real values. Remove the Hello World endpoint.
2. Add Drizzle and the migration for accounts, email tokens, and sign-up attempts, blocked from the data API. Turn off Supabase Auth in the local settings.
3. Set up PGlite for tests, applying the real migrations.
4. Create `EmailService` in the API's shared module with the Mailtrap, Resend, and fake providers.
5. Create the authentication slice in `apps/api` with the sign-up use case, the attempt limit, both emails, and the endpoint.
6. Add routing, the redirect, the "Page not found" page, and the `/api` proxy to `apps/app`, then build the sign-up page with shadcn/ui components.
7. Cover the rules with unit tests, the endpoint with Supertest, and the page with Playwright.
8. Remove `@supabase/supabase-js` from both apps, update the documentation, and write ADRs for our own authentication, for Drizzle with PGlite, and for `EmailService`.

## What not to do

- Do not use Supabase Auth or access the database from the web app.
- Do not create a session at sign-up.
- Do not build the pages of later specs, including placeholders for them.
- Do not write a custom hashing or random number algorithm; use bcrypt and Node's `crypto`.
- Do not commit real keys or tokens.

## Result

A visitor can create an account and receives a confirmation email. To verify by hand, start Supabase and both apps, sign up at `/auth/sign-up`, and check that the email is in the Mailtrap Sandbox and the account is unconfirmed in the database. Then sign up again with the same email and check that a new link arrives.

## Decisions & Open Questions

- **Shared decision:** Public authentication pages live at `/auth/*`, private pages at `/app/*`, API endpoints at `/api/v1/*`, and authentication endpoints at `/api/v1/auth/*`. Pages, endpoints, and emails are in en-US. — *Rationale:* required by the prompt. ; *Impact:* every page and endpoint follows these paths.
- **Shared decision:** The API handles accounts, passwords, tokens, and sessions itself. Supabase only provides the Postgres database, reached through Drizzle over a direct connection. Supabase Auth is not used. — *Rationale:* chosen by the user while refining `004-sign-up`, replacing the earlier choice of Supabase Auth. ; *Impact:* passwords are hashed with bcrypt, only hashes of tokens are stored, and we build and test the security rules.
- **Shared decision:** Passwords have 8 to 72 characters, with at least one letter and one number, checked in the form and the API. The maximum counts bytes. — *Rationale:* blocks the weakest passwords and is easy to explain; bcrypt ignores everything after 72 bytes. ; *Impact:* sign-up and password reset use the same rule, and passwords with accents or emoji reach the maximum sooner.
- **Shared decision:** Send emails through an `EmailService` in the API that hides the provider: Mailtrap Sandbox outside production, Resend in production. — *Rationale:* the provider can change without touching the flows. ; *Impact:* the API creates each token, builds the link, and sends the email itself.
- **Shared decision:** Automated tests use a fake email provider. — *Rationale:* tests need no account or internet connection. ; *Impact:* delivery through Mailtrap is checked by hand.
- **Shared decision:** Email links work once and expire after 1 hour. — *Rationale:* limits how long a leaked link is useful. ; *Impact:* the same limit applies to confirmation and reset links.
- **Decision:** An email with a confirmed account gets the same response as a new one, and its owner is told by email. — *Rationale:* strangers cannot find out who is registered. ; *Impact:* returning users learn it from their inbox, and there is a second template.
- **Decision:** The latest sign-up replaces an unconfirmed one. — *Rationale:* signing up again fixes an expired link or a mistyped password, and nobody can reserve another person's email with their own password. ; *Impact:* a small risk remains if someone signs up with the same email between the owner's sign-up and confirmation; a password reset recovers the account.
- **Decision:** Allow 3 sign-ups per email and 10 per IP address each hour, counted in Postgres. — *Rationale:* prevents email flooding, and works when the API runs as several copies. ; *Impact:* people behind one network share the IP limit, and someone can use up the attempts for another person's address for an hour.
- **Decision:** A failed email leaves the unconfirmed account in place and does not count toward the limit. — *Rationale:* the next attempt replaces it. ; *Impact:* no cleanup is needed when sending fails.
- **Decision:** Automated tests use PGlite with the real migrations. — *Rationale:* tests run real queries without Docker. ; *Impact:* PGlite handles one connection at a time, so simultaneous sign-ups are checked once against local Supabase.
- **Decision:** Remove Hello World, redirect `/` to `/auth/sign-up`, and add `GET /api/v1/health`. — *Rationale:* follows the URL conventions. ; *Impact:* `005-confirm-account` changes the redirect to `/app`.
- **Decision:** Remove `@supabase/supabase-js`. — *Rationale:* nothing uses it. ; *Impact:* a later spec adds it back if it needs file storage.
- **Open question:** Which routing library does `apps/app` use? — *Owner:* implementer, proposed in the plan.
- **Open question:** How is the Supabase CLI installed: on each machine or as a development dependency? — *Owner:* implementer, proposed in the plan.
