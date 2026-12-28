# Reset Password — Implementation Plan

Source spec: `.specs/007-reset-password.md`
Status: Approved

## Objective

Let a user who forgot their password set a new one from an email link, without revealing which emails have accounts.

## Success Criteria

- The acceptance criteria in the spec are met.
- There is still one password rule, one email service, and one implementation for limits.
- `bun run test` and `bun run test:e2e` pass without Docker or an internet connection.

## Scope

- In: everything under "In" in the spec.
- Out (non-goals): changing the password while signed in, changing the email address, and other ways to recover an account.

## Decisions & Assumptions

This plan builds on the sessions of `005-confirm-account` and on the attempts, `TextField`, and `notice` parameter of `006-sign-in`. Check them in the code first.

- **Answer first (ADR `0011-emails-after-the-response.md`):** the request only validates, records the attempt, and answers. Looking up the account, creating the token, and sending the email happen afterwards. A small shared runner starts this work, logs failures without the email address, and lets shutdown and tests wait for it to finish.
- **Failed emails:** the attempt is removed, as in sign-up.
- **Tokens:** add `reset_password` to the token purposes. A new request replaces the earlier link. Unconfirmed accounts get a new `confirm_account` token and the existing confirmation email.
- **Limits:** the `forgot_password` kind allows 3 per email and 10 per IP address each hour.
- **Validation endpoint:** `POST`, so that the token never appears in an API address. It does not use up the token.
- **Saving:** check the token, hash the password, then in one transaction delete the token with `DELETE ... RETURNING`, change the password, and end the user's sessions as `password_reset`. The response also clears the cookie.
- **Sign-in during a reset** (added by the orchestrator after `006-sign-in`): a sign-in that checked the old password just before the reset must not start a session just after it. Starting a session at sign-in therefore requires, under the lock on the user's row, that the password hash is still the one that was checked. Otherwise it answers `invalid_credentials`.
- **Password rule:** move the password schema out of `sign-up.schema.ts` and `sign-up-schema.ts` in each app, so that both forms use it.

## Architecture Impact

- Domain slice(s): `auth` in both apps.
- Shared module changes: the background runner in the API.
- Data model: one new value for the token purpose.
- API:
  - `POST /api/v1/auth/forgot-password` `{email}` → 202 `{"status":"check_your_email"}`; 400 validation; 429 `too_many_attempts`
  - `POST /api/v1/auth/reset-password/validate` `{token}` → 200 `{"status":"valid"}`; 400 `invalid_link`
  - `POST /api/v1/auth/reset-password` `{token, password, repeatPassword}` → 200 `{"status":"password_changed"}`; 400 validation or `invalid_link`
- UI: `/auth/forgot-password`, `/auth/reset-password`, and a "Forgot my password" link on the sign-in page.

## Implementation Slices

Each slice starts with failing tests.

1. Requesting a reset
   - Changes: the token purpose and migration, the background runner, the use case, the reset email, and the endpoint.
   - Acceptance criteria: confirmed, unconfirmed, and unknown emails get the same answer; the limits; a failed email.
   - Tests: unit for the email and runner; Supertest for each case, including that the answer does not wait for a slow email provider, and that nothing sensitive is logged.
2. Setting the new password
   - Changes: both endpoints, the shared password schema, and the transaction.
   - Acceptance criteria: validating does not use the token; a form error keeps it; success changes the password, uses the token, and ends every session.
   - Tests: Supertest for valid, used, expired, changed, and missing tokens, a confirmation token used as a reset token, a corrected form, an old session cookie, and a sign-in whose password changed after it was checked.
3. Request page
   - Changes: `/auth/forgot-password` and the link from sign-in. Reuse `check-your-email.tsx`.
   - Acceptance criteria: the same next step for every email; field errors, 429, and unreachable API.
   - Tests: Vitest for each state.
4. Reset page
   - Changes: `/auth/reset-password` and the `password-changed` notice. Read the token once, remove it from the address, and keep it in memory. Signed-in users can open this page.
   - Acceptance criteria: checking, form, and rejected-link states; the user can correct an error without a new link.
   - Tests: Vitest for each state; Playwright from the request through the email link to signing in with the new password, plus keyboard use and three widths.
5. Documentation
   - Changes: ADR 0011, and `.docs/ARCHITECTURE.md` for the background runner.

## Validation

- Automated checks from `.docs/QA.md`: `code:fix`, `format`, `lint`, `types:check`, `test`, `test:e2e`, and `build`.
- Manual QA steps (by the user, with local Supabase and Mailtrap):
  1. Request a reset from the sign-in page and open the link from the Mailtrap Sandbox.
  2. Set a new password, and check that sign-in shows the message and accepts only the new password.
  3. Open the same link again and check that it is rejected.
  4. Request a reset for an unknown email and check that the page looks the same and no email arrives.

## Risks & Open Questions

- The target hosting is Vercel, where work may stop once the response is sent — ADR 0011 records that the platform's "wait until" feature is needed there.
- Open questions: none.
