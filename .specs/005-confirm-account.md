# Confirm Account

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
  - A public page at `/auth/confirm-account` that receives the token from the confirmation email.
  - `POST /api/v1/auth/confirm-account`, which confirms the account and starts a session.
  - The session cookie, its renewal, and its CSRF protection.
  - `GET /api/v1/auth/session`, which tells the web app who is signed in.
  - Protection for private pages (`/app/*`) and private endpoints, and a simple home page at `/app`.
- **Out:**
  - Creating accounts and sending the first confirmation email (`004-sign-up`).
  - Sign-in and sign-out (`006-sign-in`) and password reset (`007-reset-password`).
  - Real content on the home page.
- **Affected areas:** `apps/api`, `apps/app`, `.docs/ARCHITECTURE.md`, and `.adrs/`.

## Context

- **Depends on:** `004-sign-up`, which provides unconfirmed accounts, the email with the token, routing, the `/api/v1` prefix, and the Supabase connection.
- **Current state:** when this spec starts, the confirmation link leads to a page that does not exist, and there are no sessions or private pages.
- **Sessions:** Supabase access tokens last 1 hour and are renewed with a refresh token that changes on each use (`supabase/config.jsonc`). The API must handle several requests renewing at the same time.
- **Assumption:** Supabase can report whether a session is still active, not only whether its token is valid. Confirm this during planning, because the one-session rule depends on it.

## Business necessity

Confirming the email address proves that the account's owner can receive messages, which password reset relies on. This spec also creates the first private area, where agents and connectors (`.docs/BUSINESS.md`) will live.

## Acceptance Criteria

- [ ] Opening a valid link confirms the account, starts a session, and leads the user to `/app`.
- [ ] A used, expired, changed, or missing token starts no session and shows an error that explains what to do next.
- [ ] The session cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` in production. Tokens never appear in a response body, in browser storage, or in logs.
- [ ] The token is removed from the browser's address once it has been used.
- [ ] Starting this session ends any earlier session of the same user.
- [ ] `/app` shows a home page with the user's first name, and reloading it keeps the user signed in.
- [ ] Opening any `/app/*` page without an active session redirects to `/auth/sign-up`, without briefly showing private content. `006-sign-in` changes this to the sign-in page.
- [ ] Private endpoints return 401 without an active session. Endpoints are private unless explicitly marked as public.
- [ ] A session is renewed without the user noticing when its access token expires.
- [ ] Requests that change data are rejected when they come from another site.
- [ ] Pages work with the keyboard alone and on mobile, tablet, and desktop widths, and screen readers announce the confirmation result.
- [ ] The checks in `.docs/QA.md` pass.

## What to do

1. Add the confirmation use case and endpoint to the authentication slice.
2. Add the session cookie, renewal, the origin check, and the rule that endpoints are private by default.
3. Add the session endpoint.
4. Build the confirmation page with its loading, success, and error states.
5. Add the protected `/app/*` area and the simple home page.
6. Cover valid, used, expired, and missing tokens, session renewal, and private access with tests.
7. Write an ADR for the cookie session and document it in `.docs/ARCHITECTURE.md`.

## What not to do

- Do not store tokens in browser storage or return them to the web app.
- Do not protect private pages in the web app alone; the API must enforce access.
- Do not build a dashboard or navigation for features that do not exist yet.

## Result

A new user opens the link from the email and arrives signed in at the home page. To verify by hand, sign up, open the link from the Mailtrap Sandbox, check that `/app` opens, then open the same link again and check that it is rejected.

## Decisions & Open Questions

- **Shared decision:** Public authentication pages live at `/auth/*`, private pages at `/app/*`, API endpoints at `/api/v1/*`, and authentication endpoints at `/api/v1/auth/*`. Pages, endpoints, and emails are in en-US. — *Rationale:* required by the prompt. ; *Impact:* every page and endpoint follows these paths.
- **Shared decision:** Use Supabase Auth, called only by `apps/api`. The web app never calls Supabase directly. — *Rationale:* Supabase handles password hashing, email tokens, and sessions, so there is less security-sensitive code to maintain. ; *Impact:* `bcrypt` is not needed, and the Supabase secret key stays on the server.
- **Shared decision:** Keep the session in a secure `HttpOnly` cookie set by the API, with `SameSite=Lax` and an origin check against CSRF. The API renews the session. — *Rationale:* scripts on the page cannot read it. ; *Impact:* the web app and API must share one address, through the Vite proxy locally and an equivalent rule in production.
- **Shared decision:** A user has one active session. Starting a session in any flow ends the earlier ones, and private requests check with Supabase that the session is still active. — *Rationale:* required by the prompt; checking only the token would leave the old device signed in until it expires. ; *Impact:* every private request includes a call to Supabase.
- **Shared decision:** Email links work once and expire after 1 hour. — *Rationale:* matches the current `otp_expiry` in `supabase/config.jsonc`. ; *Impact:* the same limit applies to confirmation and reset links.
- **Open question:** How does a user get a new link when theirs has expired? Without one, they cannot use their account. Recommended: a "send a new link" action on the error page. — *Owner:* user, at refinement.
- **Open question:** Is the account confirmed as soon as the page opens, or after pressing a button? Recommended: as soon as it opens, as the prompt describes; the trade-off is that email scanners that open links and run scripts could use the token first. — *Owner:* user, at refinement.
- **Open question:** How long does a user stay signed in without activity, and does closing the browser end the session? — *Owner:* user, at refinement.
- **Open question:** What happens when a signed-in user opens an `/auth/*` page? Recommended: redirect to `/app`, except for links from emails. — *Owner:* user, at refinement.
