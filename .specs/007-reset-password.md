# Reset Password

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
  - A public page at `/auth/forgot-password` that asks for the account's email, linked from the sign-in page.
  - `POST /api/v1/auth/forgot-password`, which sends a reset email when the account exists.
  - A public page at `/auth/reset-password` that validates the token and asks for the new password twice.
  - `POST /api/v1/auth/reset-password`, which changes the password, plus an endpoint that validates the token when the page opens.
- **Out:**
  - Changing the password while signed in.
  - Changing the account's email address.
  - Other ways to recover an account, such as SMS.
- **Affected areas:** `apps/api` and `apps/app`.

## Context

- **Depends on:** `006-sign-in`, which provides the sign-in page and is where the new password is used. It also reuses `EmailService` and the password rule from `004-sign-up`, and the session code from `005-confirm-account`.
- **Why one spec:** the prompt lists "forgot my password" and "password reset" separately, but the first sends a link to the page built by the second, so neither can be used alone.
- **Token behavior:** we create and check the token ourselves. The page can validate it when it opens without using it up; it is used only when the new password is saved.

## Business necessity

People forget passwords. Without a reset, they would lose access to their agents and connected data (`.docs/BUSINESS.md`) or need manual support for each case.

## Acceptance Criteria

Requesting a reset:

- [x] Submitting the email of a confirmed account sends an en-US email with a link to `/auth/reset-password` that contains a token.
- [x] Submitting the email of an unconfirmed account sends a new confirmation link instead of a reset link.
- [x] Submitting an unknown email sends nothing. The message, status, and response time are the same in all three cases, because the API answers before it looks up the account.
- [x] The fourth request for one email, or the eleventh from one IP address, within an hour returns 429, sends no email, and shows "Too many attempts. Try again later."
- [x] When the email cannot be sent, the failure is logged without the address, the attempt does not count, and the user can request again.
- [x] The form and the API both reject a missing or invalid email.
- [x] Requesting a reset does not change the password or end any session.

Setting the new password:

- [x] A valid link shows a form with the new password and its confirmation.
- [x] A used, expired, changed, or missing token shows an error with a link to request a new one, and the password stays the same.
- [x] The form and the API both reject a password outside the shared rule and a confirmation that does not match. After such an error, the user can correct it and submit again without a new link.
- [x] After a successful reset, the user arrives at `/auth/sign-in` with a message that the password was changed. The new password works, the old one does not, and the link cannot be used again.
- [x] After a successful reset, every session the user had before no longer works.

Quality:

- [x] Passwords and tokens never appear in logs or response bodies, and the token is removed from the browser's address after it is read.
- [x] Pages work with the keyboard alone and on mobile, tablet, and desktop widths.
- [ ] The checks in `.docs/QA.md` pass, and one email is confirmed by hand in the Mailtrap Sandbox.

## What to do

1. Add the use case and endpoint for requesting a reset, with a reset email sent through `EmailService`.
2. Add token validation and the use case and endpoint for setting the new password.
3. Build both pages and link the first one from the sign-in page.
4. Test known and unknown emails, each token failure, a corrected form, and the end of earlier sessions.

## What not to do

- Do not reveal whether an email has an account, including through a clear difference in response time.
- Do not create a second password rule or email client.
- Do not send passwords by email.

## Result

A user who forgot their password can set a new one from an email link and sign in with it. To verify by hand, request a reset, open the link from the Mailtrap Sandbox, set a new password, and check that the old password and the old link no longer work.

## Decisions & Open Questions

- **Shared decision:** Public authentication pages live at `/auth/*`, private pages at `/app/*`, API endpoints at `/api/v1/*`, and authentication endpoints at `/api/v1/auth/*`. Pages, endpoints, and emails are in en-US. — *Rationale:* required by the prompt. ; *Impact:* every page and endpoint follows these paths.
- **Shared decision:** The API handles accounts, passwords, tokens, and sessions itself. Supabase only provides the Postgres database, reached through Drizzle over a direct connection. Supabase Auth is not used. — *Rationale:* chosen by the user while refining `004-sign-up`, replacing the earlier choice of Supabase Auth. ; *Impact:* passwords are hashed with bcrypt, only hashes of tokens are stored, and we build and test the security rules.
- **Shared decision:** Keep the session in a secure `HttpOnly` cookie set by the API, with `SameSite=Lax` and an origin check against CSRF. The API renews the session. — *Rationale:* scripts on the page cannot read it. ; *Impact:* the web app and API must share one address, through the Vite proxy locally and an equivalent rule in production.
- **Shared decision:** A user has one active session. Starting a session in any flow ends the earlier ones, and private requests check in our database that the session is still active. — *Rationale:* required by the prompt. ; *Impact:* every private request includes a database query.
- **Shared decision:** Passwords have 8 to 72 characters, with at least one letter and one number, checked in the form and the API. The maximum counts bytes. — *Rationale:* blocks the weakest passwords and is easy to explain; bcrypt ignores everything after 72 bytes. ; *Impact:* sign-up and password reset use the same rule, and passwords with accents or emoji reach the maximum sooner.
- **Shared decision:** Send emails through an `EmailService` in the API that hides the provider: Mailtrap Sandbox outside production, Resend in production. — *Rationale:* the provider can change without touching the flows. ; *Impact:* the API creates each token, builds the link, and sends the email itself.
- **Shared decision:** Automated tests use a fake email provider. — *Rationale:* tests need no account or internet connection. ; *Impact:* delivery through Mailtrap is checked by hand.
- **Shared decision:** Email links work once and expire after 1 hour. — *Rationale:* limits how long a leaked link is useful. ; *Impact:* the same limit applies to confirmation and reset links.
- **Decision:** Cover "forgot my password" and "password reset" in one spec. — *Rationale:* they are one user flow. ; *Impact:* two pages in one branch.
- **Decision:** After a reset, the user signs in with the new password. — *Rationale:* it confirms that the password works. ; *Impact:* one more step.
- **Decision:** An unconfirmed account gets a confirmation link instead of a reset link. — *Rationale:* chosen by the user; it keeps the two flows separate. ; *Impact:* someone who also forgot the password must request a reset after confirming. If a stranger signed up with that email, confirming activates the stranger's password, a risk `004-sign-up` already accepts; a reset then replaces it.
- **Decision:** Allow 3 requests per email and 10 per IP address each hour. — *Rationale:* the same limits as sign-up, against email flooding. ; *Impact:* a stranger can use up the requests for another email for an hour.
- **Decision:** Answer first and send the email afterwards. — *Rationale:* a slower answer or a sending error would reveal which emails have accounts. ; *Impact:* the user is not told when sending fails, and the hosting must let work finish after the response.
- **Decision:** A reset does not lift the wait after failed sign-ins. — *Rationale:* keeps one simple rule. ; *Impact:* a blocked user may wait up to 15 minutes after a reset.
- **Open questions:** None.
