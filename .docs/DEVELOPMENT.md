# Development Guidelines

These rules apply to every code change.

## Core Principles

- **DRY (Don't Repeat Yourself):** avoid duplicating logic; extract shared abstractions when repetition is real.
- **WET (Write Everything Twice):** do not abstract prematurely; wait for a clear second use case when appropriate.
- **Clean Code:** prefer readable, explicit, and maintainable implementations.
- **SOLID:** apply SOLID principles where they improve design clarity and testability.

## Architecture & Structure

- Use **vertical slices** by domain (e.g., `agents`, `connectors`, `documents`, `billing`).
- Within a slice, keep layered boundaries:
  - **application/** — use cases and orchestration.
  - **domain/** — entities, value objects, domain services.
  - **infrastructure/** — repositories, external clients, messaging/queues, storage adapters.
  - **interface/** — HTTP controllers/handlers, DTOs, transport mapping.
- Put cross-cutting reusable code in a **shared** module (e.g., `src/modules/shared`).

## Language & URLs

- Pages, endpoints, error messages, and emails are written in **en-US**.
- **Public authentication pages:** `/auth/*`, such as `/auth/sign-up`.
- **Private pages:** `/app/*`.
- **API endpoints:** `/api/v1/*`. **Authentication endpoints:** `/api/v1/auth/*`.
- Name paths in lowercase kebab-case.

## API Errors

Every error from an API endpoint has the same shape. `fields` is present only for validation errors:

```json
{ "code": "validation_failed", "message": "...", "fields": { "email": "..." } }
```

Messages can be shown to users. Never log or return passwords, tokens, keys, or email addresses.

## Private by Default

- Every API endpoint requires a session. Add `@Public()` to the controller or method only when visitors need it. In a private endpoint, `@CurrentSession()` gives the session and its user.
- Add private pages as children of `privateRoute` in `apps/app/src/router.tsx`, and pages that signed-in users should not see as children of `visitorRoute`.
- Request private data with TanStack Query, so that a session that has ended leads to the sign-in page and cached data is removed.
- The API refuses requests that change data when they come from another address. Open the web app at exactly the address in `WEB_URL`: `localhost` and `127.0.0.1` are different.

## Database Changes

1. Edit `apps/api/src/modules/shared/database/schema.ts`.
2. Run `bun run db:generate -- --name <description>` and review the SQL in `supabase/migrations/`.
3. Run `bun run db:migrate` to apply it to local Supabase. Commit the SQL and the `meta/` files.

The `auth` schema belongs to Supabase. Never change it in a migration or write to its tables.

## Engineering Practices

- **TDD mindset:** add or update unit/integration/E2E tests to cover changed behavior.
- **Observability (O11y):** design features with logs and telemetry in mind from day one (Grafana LGTM target stack).
- **Accessibility (A11y):** all UI must be keyboard-usable, semantic, and screen-reader friendly.
- **Responsiveness:** all UI must work on desktop, tablet, and mobile.
- **Consistency:** follow existing project patterns and naming before introducing new ones.

## Implementation Checklist (per change)

- Confirm the affected domain slice and layer.
- Keep business rules in domain/application layers, not in UI/transport code.
- Add tests for the behavior you changed.
- Validate accessibility and responsiveness for UI changes.
- Run the checks listed in `QA.md`.
