# Supabase Auth

Status: Implemented
Source: User request on 2026-12-28. Original prompt:

> ok, the authentication process should be done by supabase auth, please create a spec to execute this change

Refined through an interview on the same day.

## Scope

- **In:**
  - Turning on Supabase Auth in `supabase/config.jsonc`, closed to direct sign-ups.
  - Keeping accounts, passwords, and confirmation status in Supabase Auth, which also creates and checks the tokens in email links. Only `apps/api` calls it.
  - Reducing `app.users` to a profile: the Supabase account id, first name, last name, and email.
  - Removing our password hashing, `app.email_tokens`, and `bcrypt`.
  - A fake Supabase Auth for tests, and an ADR that replaces `.adrs/0006-own-authentication.md`.
- **Out:**
  - Google or other external login, two-step verification, magic links, and phone login.
  - Profile editing, changing the email address, and deleting an account.
  - Changes to the pages, our sessions, our attempt limits, the texts of the emails, or the email providers.
  - Using `@supabase/supabase-js` or a publishable (`anon`) key in the web app.
  - Moving existing accounts: there are none.
  - The hosted Supabase project and production hosting.
- **Affected areas:** `apps/api` (`auth`, `shared`, and the test helpers), `supabase/` (settings and a migration), `apps/app/e2e` if its helpers need it, `.env.example`, `.docs/ARCHITECTURE.md`, `.docs/DEVELOPMENT.md`, `.docs/QA.md`, `.adrs/`, and `bun.lock` if a library is added or removed.

## Context

- **Depends on:** `004-sign-up`, `005-confirm-account`, `006-sign-in`, `007-reset-password`, and `009-file-storage`, all implemented.
- **Conflict with recorded decisions:** ADR 0006 chose our own authentication and turned Supabase Auth off. The reasons were our own emails and one active session per user. This spec reverses that decision for accounts, passwords, and email links. ADR 0008 (`EmailService`), ADR 0010 (cookie sessions), and ADR 0011 (emails after the response) still apply.
- **Current state:** `apps/api` handles accounts, bcrypt passwords, hashed email tokens, sessions in an `HttpOnly` cookie, and attempt limits, in `app.users`, `app.email_tokens`, `app.sessions`, and `app.attempts`. The web app has pages for every flow and calls only `apps/api`.
- **Dependents:** `app.files` refers to `app.users`, starting an upload locks the user's row, and stored files are under the user's id. Every private endpoint uses the session guard.
- **Data:** the local database has no users and no files, and there is no hosted project.
- **Supabase limits:** they count per IP address, not per email. The API calls Supabase for every user, so all users share the API's address unless IP forwarding is turned on in the hosted project.
- **Settings:** `SUPABASE_URL` and `SUPABASE_SECRET_KEY` already exist (`009-file-storage`) and are enough. The Mailtrap settings are still needed in development.
- **Tested against local Supabase Auth v2.200.0 on 2026-12-28:**
  - The API can create accounts and links with the secret key while public sign-up is off. Direct sign-up is refused, and Supabase sends no email.
  - Tokens work once, expire after 1 hour, are replaced by newer ones, and are refused for another purpose.
  - Creating a link for an unconfirmed account does not change its password. The API must change the password separately, which also stops earlier links.
  - Supabase cannot check a reset token without using it up. The stored token can be read from `auth.users`.
  - Signing in answers in about 80 ms for a known email and 6 ms for an unknown one, which reveals who has an account.
  - Simultaneous sign-ups with one email create one account, and the others get an error 500.
- **Tests:** automated tests run without Docker or Supabase (`.docs/QA.md`), so they need a fake version of Supabase Auth.

## Business necessity

Accounts protect the data that agents will use (`.docs/BUSINESS.md`). Using Supabase Auth moves the most sensitive code, such as password storage and email tokens, to a maintained service, and makes later features such as Google login easier to add. If the change waits until there are real users, their accounts will have to be moved.

## Acceptance Criteria

Unchanged for users:

- [x] Every page keeps its address, design, texts, and accessibility, and every endpoint under `/api/v1/auth` keeps its address, status codes, and body.
- [x] A visitor can sign up, confirm the account with the link in the email, and land on the private home page with a session.
- [x] A user can sign in, sign out, and reset a forgotten password with an email link.
- [x] Signing in on a second device signs the first one out at once, with the same message as today. Sessions still end after 7 days without use and after 30 days at most.
- [x] Emails are sent by `EmailService` with their current texts, including the one for someone who already has an account. Supabase sends none.

Accounts and links:

- [x] Accounts, passwords, and confirmation status are only in Supabase Auth. No password hash or email token is stored in the `app` schema.
- [x] A new sign-up creates an unconfirmed account and its profile. If one of the two fails, signing up again works.
- [x] Signing up with the email of an unconfirmed account replaces its name and password, and the earlier link stops working. A confirmed account is not changed.
- [x] Email links work once and expire after 1 hour. A newer link replaces an older one of the same kind.
- [x] After a password reset, the old password and every earlier session stop working.
- [x] Deleting an account in Supabase Studio also deletes its profile, sessions, and file records.

Security:

- [x] Passwords have 8 to 72 characters with a letter and a number, checked in the form and in the API. The maximum counts bytes.
- [x] Sign-up, sign-in, and password reset do not reveal whether an email has an account.
- [x] The limits of `.adrs/0006-own-authentication.md` stay the same: 3 sign-ups and 3 password resets per email and 10 per IP address each hour, and 5 failed sign-ins per email and 20 per IP address in 15 minutes. Supabase's own limits are high enough not to stop normal use.
- [x] Nobody can create an account by calling Supabase directly.
- [x] The API keeps no Supabase session: the one that Supabase creates when a password or link is checked is ended or dropped, and its tokens never reach the browser.
- [x] Passwords, tokens, keys, and email addresses never appear in logs. The secret key never reaches the web app.
- [x] Profiles cannot be read or changed through Supabase's data API.

Failures:

- [x] If Supabase Auth cannot be reached, the API answers with an error in the standard shape, the page lets the user try again, and the attempt does not count toward a limit. Users who are already signed in are not affected.

Files:

- [x] Uploading, listing, downloading, and deleting files work as before, and one user still cannot reach another user's files.

Quality:

- [x] `bun run infra:up` starts Supabase Auth with the right settings on a new machine, without manual steps.
- [x] `bun run test` and `bun run test:e2e` pass without Docker, Supabase, Mailtrap, or an internet connection, and the other checks in `.docs/QA.md` pass.
- [x] Every flow is run once against local Supabase Auth, including two sign-ups with the same email at the same time.
- [x] `.docs/ARCHITECTURE.md` describes Supabase Auth, no document still says that it is off, and a new ADR replaces ADR 0006.

## What to do

1. Turn on Supabase Auth locally, closed to direct sign-ups.
2. Add the part of the API that calls Supabase Auth, with a fake version for tests.
3. Change `app.users` into a profile linked to the Supabase account, with a new migration.
4. Move sign-up and confirmation, then sign-in, then password reset. The existing tests describe the behavior to keep.
5. Remove the password hashing, `app.email_tokens`, and `bcrypt`.
6. Run every flow against local Supabase, including the file endpoints.
7. Update the documentation and write the ADR.

## What not to do

- Do not keep both systems, or a second copy of passwords or confirmation status.
- Do not edit migrations that are already merged; add a new one.
- Do not expose the `app` schema, or give the web app the secret key or a Supabase token.
- Do not weaken a test to make it pass. Change one only where it checks how accounts are stored.
- Do not add other ways to sign in.

## Result

Users notice no difference, and Supabase Auth holds their accounts. To verify by hand, fill in the Mailtrap values, start the infrastructure and both apps, sign up, and open the link from the Mailtrap Sandbox. Find the account under Authentication in Supabase Studio. Then sign in on a second browser and check that the first one is signed out, and reset the password.

## Decisions & Open Questions

- **Decision:** Use Supabase Auth for accounts, passwords, and email links. — *Rationale:* chosen by the user, replacing ADR 0006. ; *Impact:* most of the `auth` slice in the API is rewritten or removed.
- **Decision:** Do not migrate accounts. — *Rationale:* none exist. ; *Impact:* the old tables can be dropped.
- **Decision:** The web app calls only our API, which calls Supabase Auth. — *Rationale:* chosen by the user; the session stays in a cookie that scripts cannot read, and the pages and files barely change. ; *Impact:* the web app needs no Supabase library or key.
- **Decision:** Our API keeps its own sessions. — *Rationale:* chosen by the user; a replaced device is signed out at once, without asking Supabase on every request. ; *Impact:* `app.sessions` stays, and blocking a user in Supabase stops new sign-ins but not a session that is already open.
- **Decision:** `EmailService` sends every email, with Mailtrap in development and Resend in production. — *Rationale:* chosen by the user; every email stays, including the one for existing accounts. ; *Impact:* Supabase only creates the links, and developers still need a Mailtrap account.
- **Decision:** Keep our attempt limits, with Supabase's as a backstop. — *Rationale:* confirmed by the user; Supabase does not count per email and would see all users as one visitor. ; *Impact:* `app.attempts` stays. Turn on IP forwarding in the hosted project before the first deployment.
- **Decision:** `app.users` keeps the account id, names, and email. — *Rationale:* sessions and files need a row to refer to, and the email cannot be changed yet. ; *Impact:* a later change of email must update both places.
- **Decision:** Deleting an account in Supabase deletes its records in `app`. — *Rationale:* no records are left without an owner. ; *Impact:* its stored files stay in the bucket until account deletion has its own spec.
- **Decision:** Direct sign-up with Supabase is off. — *Rationale:* it would skip our limits. ; *Impact:* only the API creates accounts.
- **Open questions:** None.
