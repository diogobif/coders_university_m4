# ADR 0007: Drizzle for Database Access and PGlite for Tests

Status: Accepted

## Context

The API needs transactions and typed queries. `supabase-js` cannot run a transaction across several calls. Tests need real Postgres behavior, but `bun run test` runs before every push and should not need Docker.

## Decision

- The API uses Drizzle over a direct `pg` connection (`DATABASE_URL`).
- Tables are defined in `apps/api/src/modules/shared/database/schema.ts` and live in a Postgres schema named `app`. Supabase's data API only exposes `public` and `graphql_public`, so it cannot reach them.
- `bun run db:generate` writes SQL to `supabase/migrations`, which is reviewed and committed. `bun run db:migrate` still applies it with the Supabase CLI (ADR 0003).
- API tests and the web app's browser tests use PGlite, a Postgres that runs in memory, with the real migrations.

## Consequences

- Tests run real SQL without Docker.
- PGlite handles one connection at a time, so rules about simultaneous requests also need a check against local Supabase.
- Never add `app` to the exposed schemas in `supabase/config.jsonc`.
