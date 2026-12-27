# Sign Up

Status: Draft
Source: User request on 2026-12-27, split with `/breakdown-specs` and approved as a list on the same day. Original prompt:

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
  - `POST /api/v1/auth/sign-up`, which creates an unconfirmed account in Supabase Auth and sends the confirmation email.
  - An `EmailService` with a Mailtrap provider, a Resend provider, and a fake provider for tests.
  - The groundwork this flow needs first: page routing, the `/api/v1` prefix, the local `/api` proxy, the Supabase connection, and environment variables.
  - Documentation of the en-US and URL conventions, and removal of `bcrypt`.
- **Out:**
  - Handling the confirmation link and creating a session (`005-confirm-account`).
  - Sign-in and sign-out (`006-sign-in`) and password reset (`007-reset-password`).
  - Google or other external login, two-step verification, and profile editing.
  - Production hosting, and the Resend account and domain.
- **Affected areas:** `apps/api`, `apps/app`, `supabase/config.jsonc`, `.docs/ARCHITECTURE.md`, `.docs/DEVELOPMENT.md`, `.docs/QA.md`, `.adrs/`, and an example environment file.

## Context

- **Depends on:** None.
- **Current state:** `apps/api` only has `GET /` and `apps/app` only renders "Hello World" at `/`. There is no router, no API call from the web app, no use of Supabase in code, and no environment file.
- **Architecture:** `.docs/ARCHITECTURE.md` lists both Supabase Auth and `bcrypt`. This spec resolves that by removing `bcrypt`. `.adrs/0001-single-app-topology.md` left the way the app calls the API to a future spec; this is that spec.
- **Supabase settings:** `supabase/config.jsonc` has email confirmation off, a minimum password length of 6 with no character rules, and a `site_url` on port 3000, while the app runs on 5173.
- **UI:** `.docs/DESIGN.md` (light theme only) and `.docs/DESIGN_SYSTEM.md` (shadcn/ui). `apps/app/src/styles.css` has no tokens yet for inputs and error states.
- **Assumption:** the Supabase admin API can create an unconfirmed user and return the token without sending an email. Confirm this, and whether it enforces the password rule, during planning.
- **Risk:** `supabase start` has not been run in this repository yet, and it needs Docker.

## Business necessity

Agents and connected data sources (`.docs/BUSINESS.md`) must belong to someone. Accounts are the first step, and a confirmed email address ensures that password resets reach the account's owner. Without this, no user-specific feature can be built.

## Acceptance Criteria

- [ ] `/auth/sign-up` can be opened without a session and shows the five fields, each with a visible label.
- [ ] Submitting valid data creates an unconfirmed account with the first and last name, creates no session, and shows a message asking the user to check their email.
- [ ] The confirmation email is in en-US and links to `/auth/confirm-account` on the web app with a token. The link does not work until `005-confirm-account` is implemented.
- [ ] The form and the API both reject a missing field, an invalid email, a password outside the shared rule, and a repeat password that does not match. The form shows each error next to its field.
- [ ] Submitting an email that already has an account never creates a second account or changes the existing one's password.
- [ ] If the email cannot be sent, the user sees an error and can try again with the same address.
- [ ] Outside production, emails go to Mailtrap. In production, they go to Resend. The sign-up code does not reference either provider.
- [ ] The API refuses to start when a required environment variable is missing, and names the variable.
- [ ] Passwords, tokens, and keys never appear in logs, responses, or the web app's build.
- [ ] Every API endpoint is under `/api/v1`, and authentication endpoints are under `/api/v1/auth`.
- [ ] `.docs/DEVELOPMENT.md` states that pages, endpoints, and emails are in en-US, and documents the URL conventions.
- [ ] `bcrypt` and `@types/bcrypt` are gone from `apps/api/package.json` and `.docs/ARCHITECTURE.md`.
- [ ] The page works with the keyboard alone and on mobile, tablet, and desktop widths.
- [ ] The checks in `.docs/QA.md` pass, and one email is confirmed by hand in the Mailtrap Sandbox.

## What to do

1. Add the `/api/v1` prefix, environment validation, and an example environment file without real values.
2. Update `supabase/config.jsonc`: email confirmation on, the shared password rule, and the web app's address.
3. Create `EmailService` in the API's shared module with the Mailtrap, Resend, and fake providers.
4. Create the authentication slice in `apps/api` with the sign-up use case and endpoint.
5. Add routing and the `/api` proxy to `apps/app`, then build the sign-up page with shadcn/ui components.
6. Cover the rules with unit tests, the endpoint with Supertest, and the page with Playwright.
7. Remove `bcrypt`, update the documentation, and write ADRs for Supabase Auth behind the API and for `EmailService`.

## What not to do

- Do not call Supabase from the web app or expose its secret key.
- Do not create a session at sign-up.
- Do not build the pages of later specs, including placeholders for them.
- Do not commit real keys or tokens.

## Result

A visitor can create an account and receives a confirmation email. To verify by hand, start Supabase and both apps, sign up at `/auth/sign-up`, and check that the email is in the Mailtrap Sandbox and the account is unconfirmed in Supabase Studio.

## Decisions & Open Questions

- **Shared decision:** Public authentication pages live at `/auth/*`, private pages at `/app/*`, API endpoints at `/api/v1/*`, and authentication endpoints at `/api/v1/auth/*`. Pages, endpoints, and emails are in en-US. — *Rationale:* required by the prompt. ; *Impact:* every page and endpoint follows these paths.
- **Shared decision:** Use Supabase Auth, called only by `apps/api`. The web app never calls Supabase directly. — *Rationale:* Supabase handles password hashing, email tokens, and sessions, so there is less security-sensitive code to maintain. ; *Impact:* `bcrypt` is not needed, and the Supabase secret key stays on the server.
- **Shared decision:** Passwords have 8 to 72 characters, with at least one letter and one number, checked in the form, the API, and Supabase. — *Rationale:* blocks the weakest passwords and is easy to explain; 72 is the limit in Supabase. ; *Impact:* sign-up and password reset use the same rule.
- **Shared decision:** Send emails through an `EmailService` in the API that hides the provider: Mailtrap Sandbox outside production, Resend in production. Supabase creates the tokens but sends no emails. — *Rationale:* the provider can change without touching the flows. ; *Impact:* the API builds each link from a Supabase token and sends the email itself.
- **Shared decision:** Automated tests use a fake email provider. — *Rationale:* tests need no account or internet connection. ; *Impact:* delivery through Mailtrap is checked by hand.
- **Shared decision:** Email links work once and expire after 1 hour. — *Rationale:* matches the current `otp_expiry` in `supabase/config.jsonc`. ; *Impact:* the same limit applies to confirmation and reset links.
- **Open question:** What does the user see when the email already has an account? Recommended: the same "check your email" message, so the page does not reveal who has an account; the trade-off is that a returning user gets less help. — *Owner:* user, at refinement.
- **Open question:** Are names stored in Supabase's user data or in a separate profile table? Recommended: user data, because no feature needs to query names yet. — *Owner:* user, at refinement.
- **Open question:** What happens to the current `GET /` endpoint and the `/` page? Recommended: remove the "Hello World" endpoint and redirect `/` to `/auth/sign-up` until `005-confirm-account` adds the home page. — *Owner:* user, at refinement.
- **Open question:** Do automated tests use a real local Supabase, which needs Docker, or a fake? `bun run test:e2e` currently needs no running services. — *Owner:* user, at refinement.
- **Open question:** How many sign-up attempts are allowed? Supabase's email limit may not apply, because the API sends the emails. — *Owner:* user, at refinement.
- **Open question:** Which routing library does `apps/app` use? — *Owner:* implementer, at planning.
