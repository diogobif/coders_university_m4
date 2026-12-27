# ADR 0008: One EmailService with Mailtrap and Resend

Status: Accepted

## Context

Authentication sends emails. Development must not reach real inboxes, and production needs real delivery.

## Decision

- Features send email only through `EmailService` in the API's shared module and do not know the provider.
- `APP_ENV` selects it: `development` uses the Mailtrap Sandbox, `production` uses Resend, and `test` keeps emails in memory. It is separate from `NODE_ENV`, because hosting previews often run with `NODE_ENV=production`.
- Both providers are called over HTTP with `fetch` and a 10-second timeout, without their libraries.
- The API refuses to start when the selected provider's settings are missing.

## Consequences

- Changing the provider touches one file.
- Each developer needs a Mailtrap account.
- Emails are sent during the request, so the user learns at once when sending fails, and a slow provider makes the request slow.
- Resend is covered only by tests with a simulated response until there is an account and a domain.
