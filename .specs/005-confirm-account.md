# Confirm Account

Status: Implemented
Source: User request on 2026-12-27, split with `/breakdown-specs` and approved as a list on the same day. Refined with the user on 2026-12-28. Original prompt:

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
  - A public page at `/auth/confirm-account` that receives the token from the confirmation email.
  - `POST /api/v1/auth/confirm-account`, which confirms the account and starts a session.
  - The sessions table, the session cookie, its renewal, and its CSRF protection.
  - `GET /api/v1/auth/session`, which tells the web app who is signed in.
  - Protection for private pages (`/app/*`) and private endpoints, and a simple home page at `/app`.
- **Out:**
  - Creating accounts and sending the first confirmation email (`004-sign-up`).
  - Sign-in and sign-out (`006-sign-in`) and password reset (`007-reset-password`).
  - Real content on the home page.
- **Affected areas:** `apps/api`, `apps/app`, `.docs/ARCHITECTURE.md`, and `.adrs/`.

## Context

- **Depends on:** `004-sign-up`, which provides unconfirmed accounts, the email with the token, routing, the `/api/v1` prefix, and the database connection.
- **Current state:** when this spec starts, the confirmation link leads to a page that does not exist, and there are no sessions or private pages.
- **Sessions:** we create and store sessions in our own database. The cookie holds a random token, and the database stores only its hash.

## Business necessity

Confirming the email address proves that the account's owner can receive messages, which password reset relies on. This spec also creates the first private area, where agents and connectors (`.docs/BUSINESS.md`) will live.

## Acceptance Criteria

- [x] Opening a valid link shows a "Confirm my account" button, and nothing changes until it is pressed. Pressing it confirms the account, starts a session, and leads the user to `/app`.
- [x] A used, expired, changed, or missing token starts no session and shows an error with a link to `/auth/sign-up`, where signing up again sends a new link.
- [x] The session cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` in production. Tokens never appear in a response body, in browser storage, or in logs.
- [x] The token is removed from the browser's address as soon as the page has read it.
- [ ] Starting this session ends any earlier session of the same user, including when two start at the same time. The database itself prevents two active sessions for one user, and the ended session is kept with the reason it ended.
- [x] `/app` shows a home page with the user's first name, and reloading it keeps the user signed in.
- [x] Opening any `/app/*` page without an active session redirects to `/auth/sign-up`, without briefly showing private content. `006-sign-in` changes this to the sign-in page.
- [x] Private endpoints return 401 without an active session. Endpoints are private unless explicitly marked as public.
- [x] Using the app extends the session to 7 days from then, up to 30 days after it started. It survives closing the browser. An expired session gives no access.
- [x] A signed-in user who opens an `/auth/*` page is sent to `/app`, except on pages opened from email links.
- [x] `/` redirects to `/app`.
- [x] Requests that change data are rejected when they come from another site.
- [x] Pages work with the keyboard alone and on mobile, tablet, and desktop widths, and screen readers announce the confirmation result.
- [x] The checks in `.docs/QA.md` pass.

## What to do

1. Add the confirmation use case and endpoint to the authentication slice.
2. Add the sessions table, the session cookie, renewal, the origin check, and the rule that endpoints are private by default.
3. Add the session endpoint.
4. Build the confirmation page with its button, loading, and error states.
5. Add the protected `/app/*` area and the simple home page.
6. Cover valid, used, expired, and missing tokens, session renewal, and private access with tests.
7. Write an ADR for the cookie session and document it in `.docs/ARCHITECTURE.md`.

## What not to do

- Do not store tokens in browser storage or return them to the web app.
- Do not protect private pages in the web app alone; the API must enforce access.
- Do not build a dashboard or navigation for features that do not exist yet.

## Result

A new user opens the link from the email, presses the button, and arrives signed in at the home page. To verify by hand, sign up, open the link from the Mailtrap Sandbox, press the button, check that `/app` opens, then open the same link again, press the button, and check that it is rejected.

## Decisions & Open Questions

- **Shared decision:** Public authentication pages live at `/auth/*`, private pages at `/app/*`, API endpoints at `/api/v1/*`, and authentication endpoints at `/api/v1/auth/*`. Pages, endpoints, and emails are in en-US. — *Rationale:* required by the prompt. ; *Impact:* every page and endpoint follows these paths.
- **Shared decision:** The API handles accounts, passwords, tokens, and sessions itself. Supabase only provides the Postgres database, reached through Drizzle over a direct connection. Supabase Auth is not used. — *Rationale:* chosen by the user while refining `004-sign-up`, replacing the earlier choice of Supabase Auth. ; *Impact:* passwords are hashed with bcrypt, only hashes of tokens are stored, and we build and test the security rules.
- **Shared decision:** Keep the session in a secure `HttpOnly` cookie set by the API, with `SameSite=Lax` and an origin check against CSRF. The API renews the session. — *Rationale:* scripts on the page cannot read it. ; *Impact:* the web app and API must share one address, through the Vite proxy locally and an equivalent rule in production.
- **Shared decision:** A user has one active session. Starting a session in any flow ends the earlier ones, and private requests check in our database that the session is still active. — *Rationale:* required by the prompt. ; *Impact:* every private request includes a database query.
- **Shared decision:** Email links work once and expire after 1 hour. — *Rationale:* limits how long a leaked link is useful. ; *Impact:* the same limit applies to confirmation and reset links.
- **Decision:** The account is confirmed when the user presses a button. — *Rationale:* chosen by the user; email scanners that open links cannot use up the token. ; *Impact:* one extra click for everyone.
- **Decision:** A session lasts 7 days without use and 30 days at most, and survives closing the browser. — *Rationale:* regular users stay signed in, and a stolen session has a limit. ; *Impact:* users of shared computers must sign out, which `006-sign-in` adds.
- **Decision:** A rejected link leads to the sign-up page. — *Rationale:* signing up again already sends a new link (`004-sign-up`). ; *Impact:* the user fills in the form again.
- **Decision:** A signed-in user is sent from `/auth/*` to `/app`, except on pages opened from email links. — *Rationale:* those pages are of no use when signed in, but email links must always work. ; *Impact:* sign-up now checks for a session first.
- **Decision:** Ended sessions are kept with a reason until they are 30 days old. — *Rationale:* `006-sign-in` explains why a device was signed out. ; *Impact:* old rows are deleted when the user starts a new session.
- **Open questions:** None.
