# Sign In and Sign Out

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

Sign-out is not in the original prompt. The user added it when approving the list.

## Scope

- **In:**
  - A public page at `/auth/sign-in` with email and password.
  - `POST /api/v1/auth/sign-in`, which starts a session and ends the user's earlier ones.
  - `POST /api/v1/auth/sign-out` and a sign-out button in the private area.
  - Sending visitors without an active session from `/app/*` to `/auth/sign-in`.
  - Links between the sign-in and sign-up pages.
- **Out:**
  - Password reset, including the "Forgot my password" link (`007-reset-password`).
  - "Remember me", a list of active devices, external login, and two-step verification.
- **Affected areas:** `apps/api` and `apps/app`.

## Context

- **Depends on:** `005-confirm-account`, which provides confirmed accounts, the session cookie, protected pages and endpoints, and the home page. It depends on `004-sign-up`.
- **Current state:** when this spec starts, the only way to get a session is to confirm a new account, and there is no way to end one.
- **One session:** `005-confirm-account` already checks on each private request that the session is active. This spec makes the rule visible to users, because signing in on a second device is now possible.
- **Limits:** `004-sign-up` counts sign-up attempts in Postgres. Sign-in needs its own limit against password guessing and can reuse that code.

## Business necessity

Users must be able to return to their agents and data (`.docs/BUSINESS.md`). Allowing one session at a time reduces account sharing and closes forgotten sessions, and signing out protects accounts on shared computers.

## Acceptance Criteria

Sign-in:

- [x] A confirmed user with the right email and password gets a new session and arrives at `/app`.
- [x] An unknown email and a wrong password give the same error message and status, so the response does not reveal which accounts exist.
- [x] An unconfirmed account gets no session. With the correct password, the user is asked to confirm their email and sees a link to `/auth/sign-up` to get a new one. With a wrong password, they see the normal error.
- [x] After 5 failed sign-ins for one email or 20 from one IP address within 15 minutes, sign-in returns 429 and shows "Too many attempts. Try again later.", even with the correct password. Failures count whether or not the account exists, and a successful sign-in clears those of its email.
- [x] The form and the API both reject a missing or invalid email and a missing password.
- [x] Opening any `/app/*` page without an active session redirects to `/auth/sign-in`.

One active session:

- [x] After a user signs in on device B, the next request from device A returns 401, and device A is sent to `/auth/sign-in`, which explains that the account was used on another device. The explanation appears once.
- [x] Device A cannot renew its old session.
- [x] A failed sign-in does not end the user's current session.
- [x] Signing in does not affect other users' sessions.

Sign-out:

- [x] Signing out ends the session in the database, clears the cookie, and leads to `/auth/sign-in`.
- [x] After signing out, the old cookie no longer gives access, and the browser's back button shows no private content.
- [x] Signing out with an expired session still clears the cookie and shows no error.

Quality:

- [x] Passwords and tokens never appear in logs or response bodies.
- [ ] Pages work with the keyboard alone, on mobile, tablet, and desktop widths, and with password managers.
- [x] The checks in `.docs/QA.md` pass.

## What to do

1. Add the sign-in use case and endpoint, reusing the session code from `005-confirm-account`.
2. Add the sign-out use case and endpoint.
3. Build the sign-in page and link it with the sign-up page.
4. Change the redirect for visitors without a session, and add the sign-out button.
5. Test the one-session rule with two separate browser sessions, and cover each failure case.

## What not to do

- Do not create a second way of storing or checking sessions.
- Do not add a "Forgot my password" link before the page exists.
- Do not add sign-in options that are out of scope.

## Result

Users can sign in and out, and only the most recent sign-in stays active. To verify by hand, sign in with two different browsers, reload the first one, and check that it returns to the sign-in page.

## Decisions & Open Questions

- **Shared decision:** Public authentication pages live at `/auth/*`, private pages at `/app/*`, API endpoints at `/api/v1/*`, and authentication endpoints at `/api/v1/auth/*`. Pages, endpoints, and emails are in en-US. — *Rationale:* required by the prompt. ; *Impact:* every page and endpoint follows these paths.
- **Shared decision:** The API handles accounts, passwords, tokens, and sessions itself. Supabase only provides the Postgres database, reached through Drizzle over a direct connection. Supabase Auth is not used. — *Rationale:* chosen by the user while refining `004-sign-up`, replacing the earlier choice of Supabase Auth. ; *Impact:* passwords are hashed with bcrypt, only hashes of tokens are stored, and we build and test the security rules.
- **Shared decision:** Keep the session in a secure `HttpOnly` cookie set by the API, with `SameSite=Lax` and an origin check against CSRF. The API renews the session. — *Rationale:* scripts on the page cannot read it. ; *Impact:* the web app and API must share one address, through the Vite proxy locally and an equivalent rule in production.
- **Shared decision:** A user has one active session. Starting a session in any flow ends the earlier ones, and private requests check in our database that the session is still active. — *Rationale:* required by the prompt. ; *Impact:* every private request includes a database query.
- **Decision:** Include sign-out in this spec. — *Rationale:* the user approved it; without it, users cannot end their session. ; *Impact:* one more endpoint and a button in the private area.
- **Decision:** The first device is signed out on its next request. — *Rationale:* an open page only learns about it by contacting the API; an instant notice would need a live connection. ; *Impact:* an idle page stays visible until the user does something.
- **Decision:** The first device shows why it was signed out. — *Rationale:* an unexplained sign-out looks like a fault, and the message warns of someone else using the account. ; *Impact:* the API tells a replaced session apart from an expired one.
- **Decision:** An unconfirmed user learns it only after entering the correct password. — *Rationale:* strangers cannot find out who has an account. ; *Impact:* the way to a new link is signing up again.
- **Decision:** Sign-in always leads to `/app`. — *Rationale:* required by the prompt. ; *Impact:* the page first requested is not remembered.
- **Decision:** Allow 5 failures per email and 20 per IP address in 15 minutes. — *Rationale:* stops password guessing with a short wait. ; *Impact:* a stranger can block an email for 15 minutes at a time, and people behind one network share the IP limit.
- **Decision:** Attempts of every kind share one table and one implementation. — *Rationale:* sign-in needs the same rules as sign-up with other limits, and `007-reset-password` needs them too. ; *Impact:* `sign_up_attempts` is replaced; its rows live for an hour at most, so none are moved.
- **Open questions:** None.
