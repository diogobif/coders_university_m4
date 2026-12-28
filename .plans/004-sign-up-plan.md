# Sign Up — Implementation Plan

Source spec: `.specs/004-sign-up.md`
Status: Approved

## Objective

Let a visitor create an account at `/auth/sign-up` and receive a confirmation email. This is the first product feature, so it also adds the database, email, routing, and API conventions that later specs use.

## Success Criteria

- The acceptance criteria in the spec are met.
- `bun run test` and `bun run test:e2e` pass without Docker or an internet connection.
- The finished flow works against local Supabase and the Mailtrap Sandbox.

## Scope

- In: everything under "In" in the spec.
- Out (non-goals): using the confirmation token, sessions, sign-in, password reset, a landing page, and hosting.

## Decisions & Assumptions

Database (ADR `0007-drizzle-and-pglite.md`):

- Tables live in a Postgres schema named `app` — Supabase's data API only exposes `public` and `graphql_public`; account data stays out of it.
- Drizzle uses the `pg` driver, and `drizzle-kit` generates SQL into `supabase/migrations` with Supabase's file naming — `bun run db:migrate` stays the same; generated SQL is reviewed before it is committed.
- One `INSERT ... ON CONFLICT (email) DO UPDATE ... WHERE confirmed_at IS NULL` creates or replaces the account — safe with simultaneous sign-ups; when it returns no row, the account is confirmed and stays unchanged.
- Tests run on PGlite with the real migrations — no Docker; simultaneous requests are checked in slice 7.

Authentication (ADR `0006-own-authentication.md`):

- Supabase Auth is not used, and is turned off in `supabase/config.jsonc`.
- Passwords use bcrypt with a cost of 12. The password is hashed in every case, including for confirmed accounts, so response time reveals little.
- Email tokens are 32 random bytes from Node's `crypto`. The link contains the token; the database stores its SHA-256 hash and its expiry, 1 hour later.
- Emails are trimmed and lowercased before they are used or stored.
- Attempts store the normalized email, the IP address, and the time. A sign-up records its attempt in a transaction that locks that email and IP address, so simultaneous requests cannot pass the limit. Attempts older than 1 hour are deleted. A failed email removes its attempt.
- The visitor's IP address is read from proxy headers only for the number of proxies set in `TRUST_PROXY_HOPS` (default 0).

Email (ADR `0008-email-service.md`):

- `APP_ENV` selects the provider: `production` uses Resend, `development` Mailtrap Sandbox, and `test` the fake. The API refuses to start with the fake outside `test`.
- Mailtrap and Resend are called over HTTP with `fetch` and a 10-second timeout — one request each does not justify two libraries.
- Each email has an HTML and a plain-text version, and names from the form are escaped in the HTML.

API and web app:

- Zod validates requests and environment variables. Error responses have one shape: a code, a message, and, for validation, the errors by field.
- The app and the API each have their own password rule, tested with the same list of examples — a shared package is not worth it for one form.
- TanStack Router with routes defined in code; React Hook Form with Zod and shadcn/ui for the form; TanStack Query for the request.
- Vite forwards `/api` to the API. Browser tests start the API from source with Bun, using PGlite and the fake email provider.

Environment variables: `APP_ENV`, `PORT`, `WEB_URL`, `DATABASE_URL`, `EMAIL_FROM`, `TRUST_PROXY_HOPS`, `MAILTRAP_API_TOKEN` and `MAILTRAP_INBOX_ID` (development), and `RESEND_API_KEY` (production). `apps/api/.env.example` lists them without real values.

Assumptions:

- Work happens on `feat/004-sign-up`, created from `docs/authentication-specs`, so one pull request carries the specs, plan, and code.
- The Supabase CLI is already a development dependency (3.8.0).

## Architecture Impact

- Domain slice(s): `auth` in `apps/api/src/modules/auth` and `apps/app/src/modules/auth`.
- Layers touched in the API:
  - domain: password rule, email normalization, token creation
  - application: the sign-up use case, with interfaces for accounts, attempts, hashing, and email
  - infrastructure: Drizzle repositories and bcrypt
  - interface: controller and request validation
- Shared module changes: `apps/api/src/modules/shared` gets configuration, database, email, and error handling.
- Data model, in schema `app`:
  - `users`: id, first name, last name, unique normalized email, password hash, confirmed at, created at, updated at
  - `email_tokens`: id, user, purpose (`confirm_account`), unique token hash, expires at, created at; one per user and purpose
  - `sign_up_attempts`: id, email, IP address, created at; indexed by email and by IP address with time
- API:
  - `GET /api/v1/health` → 200 `{"status":"ok"}`
  - `POST /api/v1/auth/sign-up` → 202 with the same body in every accepted case; 400 validation; 429 too many attempts; 503 email not sent
- UI: `/` redirects to `/auth/sign-up`; `/auth/sign-up`; "Page not found" for everything else.

## Implementation Slices

Each slice starts with failing tests.

1. API setup
   - Changes: `apps/api/src/main.ts`, `app.module.ts`, `modules/shared/config`, `modules/health`, `.env.example`; remove `modules/hello` and its tests.
   - Acceptance criteria: endpoints are under `/api/v1`, health returns 200, and a missing variable stops the API and is named.
   - Tests: unit for configuration; Supertest for health and the removed endpoint.
2. Database
   - Changes: Drizzle settings, tables, migration, `modules/shared/database`, a PGlite test helper, `supabase/config.jsonc`; remove `@supabase/supabase-js` from both apps.
   - Acceptance criteria: the migration applies from empty, and the database rejects a duplicate email.
   - Tests: integration on PGlite.
3. EmailService
   - Changes: `modules/shared/email` with the service and three providers.
   - Acceptance criteria: `APP_ENV` selects the provider, and a provider error or timeout is reported without exposing keys.
   - Tests: unit with a simulated HTTP response.
4. Sign-up endpoint
   - Changes: `modules/auth` in the API, both email templates, and error handling.
   - Acceptance criteria: new, unconfirmed, and confirmed emails; limits; email failure; nothing sensitive in logs or responses.
   - Tests: unit for the rules and use case; Supertest with PGlite and the fake provider for every status.
5. Web routing
   - Changes: `apps/app/src/main.tsx`, router, "Page not found" page, `/api` proxy; remove `App.tsx` and its tests.
   - Acceptance criteria: `/` redirects, and unknown addresses show the page.
   - Tests: Vitest for the routes; Playwright for the redirect.
6. Sign-up page
   - Changes: `apps/app/src/modules/auth`, shadcn/ui components, missing color tokens in `styles.css`, Playwright settings, and the API start file for browser tests.
   - Acceptance criteria: errors by field, loading, success, 429, and unreachable API; keyboard, screen reader, and three screen widths.
   - Tests: Vitest for the form; Playwright for sign-up from form to email, errors, and keyboard use.
7. Documentation and real check
   - Changes: `.docs/ARCHITECTURE.md`, `.docs/DEVELOPMENT.md`, `.docs/QA.md`, `README.md`, three ADRs, and the spec.
   - Acceptance criteria: documentation matches the code, and the flow works on local Supabase and Mailtrap.
   - Tests: the manual steps below and two simultaneous sign-ups with a temporary script.

## Validation

- Automated checks from `.docs/QA.md`: `code:fix`, `format`, `lint`, `types:check`, `test`, `test:e2e`, and `build`.
- Manual QA steps:
  1. Copy `apps/api/.env.example` to `.env` and fill in the Mailtrap values.
  2. Run `bunx supabase start`, `bun run db:migrate`, and `bun run dev`.
  3. Sign up at `http://localhost:5173`, then find the email in the Mailtrap Sandbox.
  4. Check that the account is unconfirmed and that the password and token are stored as hashes.
  5. Sign up again with the same email and check that a new email arrives.
  6. Mark the account as confirmed in the database, sign up once more, and check that the "already have an account" email arrives.
  7. Submit a fourth time and check the "Too many attempts" message.
  8. Request the `app` tables through Supabase's data API and check that access is refused.
  9. Use the page with only the keyboard, and at mobile, tablet, and desktop widths.

## Risks & Open Questions

- The development machine has Node 22.22.3 and `package.json` asks for 24 or newer — the user is advised to upgrade; any failure caused by this is reported.
- Drizzle, PGlite, or TanStack Router may not work well with TypeScript 7 or the CommonJS API — check at the start of slices 2 and 5, and stop to ask if a planned library has to change.
- `supabase migration up` may not accept the extra files that `drizzle-kit` writes — check in slice 2.
- Resend cannot be tested for real without an account and a domain — covered by unit tests until hosting is set up.
- The final check needs the user's Mailtrap values in `apps/api/.env` — the spec is not finished or committed until it is done.
- Open questions: none.
