# Reset Password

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
  - A public page at `/auth/forgot-password` that asks for the account's email, linked from the sign-in page.
  - `POST /api/v1/auth/forgot-password`, which sends a reset email when the account exists.
  - A public page at `/auth/reset-password` that validates the token and asks for the new password twice.
  - `POST /api/v1/auth/reset-password`, which changes the password, plus an endpoint to validate the token if planning shows that one is needed.
- **Out:**
  - Changing the password while signed in.
  - Changing the account's email address.
  - Other ways to recover an account, such as SMS.
- **Affected areas:** `apps/api` and `apps/app`.

## Context

- **Depends on:** `006-sign-in`, which provides the sign-in page and is where the new password is used. It also reuses `EmailService` and the password rule from `004-sign-up`, and the session code from `005-confirm-account`.
- **Why one spec:** the prompt lists "forgot my password" and "password reset" separately, but the first sends a link to the page built by the second, so neither can be used alone.
- **Token behavior:** Supabase normally uses up a token when it is checked, and starts a session. Validating it when the page opens and using it again when the form is sent therefore needs a deliberate design.

## Business necessity

People forget passwords. Without a reset, they would lose access to their agents and connected data (`.docs/BUSINESS.md`) or need manual support for each case.

## Acceptance Criteria

Requesting a reset:

- [ ] Submitting the email of a confirmed account sends an en-US email with a link to `/auth/reset-password` that contains a token.
- [ ] Submitting an unknown email sends nothing and shows the same message and status as a known one.
- [ ] The form and the API both reject a missing or invalid email.
- [ ] Requesting a reset does not change the password or end any session.

Setting the new password:

- [ ] A valid link shows a form with the new password and its confirmation.
- [ ] A used, expired, changed, or missing token shows an error with a link to request a new one, and the password stays the same.
- [ ] The form and the API both reject a password outside the shared rule and a confirmation that does not match. After such an error, the user can correct it and submit again without a new link.
- [ ] After a successful reset, the new password works, the old one does not, and the link cannot be used again.
- [ ] After a successful reset, every session the user had before no longer works.

Quality:

- [ ] Passwords and tokens never appear in logs or response bodies, and the token is removed from the browser's address after it is read.
- [ ] Pages work with the keyboard alone and on mobile, tablet, and desktop widths.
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
- **Shared decision:** Use Supabase Auth, called only by `apps/api`. The web app never calls Supabase directly. — *Rationale:* Supabase handles password hashing, email tokens, and sessions, so there is less security-sensitive code to maintain. ; *Impact:* `bcrypt` is not needed, and the Supabase secret key stays on the server.
- **Shared decision:** Keep the session in a secure `HttpOnly` cookie set by the API, with `SameSite=Lax` and an origin check against CSRF. The API renews the session. — *Rationale:* scripts on the page cannot read it. ; *Impact:* the web app and API must share one address, through the Vite proxy locally and an equivalent rule in production.
- **Shared decision:** A user has one active session. Starting a session in any flow ends the earlier ones, and private requests check with Supabase that the session is still active. — *Rationale:* required by the prompt; checking only the token would leave the old device signed in until it expires. ; *Impact:* every private request includes a call to Supabase.
- **Shared decision:** Passwords have 8 to 72 characters, with at least one letter and one number, checked in the form, the API, and Supabase. — *Rationale:* blocks the weakest passwords and is easy to explain; 72 is the limit in Supabase. ; *Impact:* sign-up and password reset use the same rule.
- **Shared decision:** Send emails through an `EmailService` in the API that hides the provider: Mailtrap Sandbox outside production, Resend in production. Supabase creates the tokens but sends no emails. — *Rationale:* the provider can change without touching the flows. ; *Impact:* the API builds each link from a Supabase token and sends the email itself.
- **Shared decision:** Automated tests use a fake email provider. — *Rationale:* tests need no account or internet connection. ; *Impact:* delivery through Mailtrap is checked by hand.
- **Shared decision:** Email links work once and expire after 1 hour. — *Rationale:* matches the current `otp_expiry` in `supabase/config.jsonc`. ; *Impact:* the same limit applies to confirmation and reset links.
- **Decision:** Cover "forgot my password" and "password reset" in one spec. — *Rationale:* they are one user flow. ; *Impact:* two pages in one branch.
- **Open question:** Is the user signed in after the reset, or sent to `/auth/sign-in`? Recommended: sent to sign in, which confirms that the new password works. — *Owner:* user, at refinement.
- **Open question:** What happens when the account exists but is unconfirmed? — *Owner:* user, at refinement.
- **Open question:** How many reset emails can be requested for one address? Supabase's email limit may not apply, because the API sends the emails. — *Owner:* user, at refinement.
- **Open question:** How is the token validated when the page opens without using it up before the form is sent? — *Owner:* implementer, at planning.
