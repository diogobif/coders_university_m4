# QA & Validation

Run the relevant checks before considering a task complete. If a command is not available yet in the current workspace, note the gap explicitly.

## Required Checks

- **Lint (fix):** `bun run code:fix`
- **Lint (check-only alias):** `bun run lint`
- **Format:** `bun run format`
- **Type check:** `bun run types:check`
- **Type check (compatibility alias):** `bun run check-types`
- **Unit + integration tests:** `bun run test`
- **E2E tests:** `bun run test:e2e`
- **Build:** `bun run build`

## Canonical Workspace Commands (reference)

Root scripts (see `package.json`), executed across workspaces via Turborepo unless noted:

- `bun run code:fix` — OXLint with `--fix` across all workspaces (`turbo run code:fix`).
- `bun run lint` — check-only OXLint across all workspaces (backward-compat alias).
- `bun run format` — OXFmt formatting at the repository root (`oxfmt`).
- `bun run types:check` — TypeScript checks (`turbo run check-types`); `bun run check-types` remains as a backward-compat alias.
- `bun run test` — Vitest unit/smoke tests across workspaces.
- `bun run test:e2e` — API Supertest smoke (`apps/api`) + Playwright browser smoke (`apps/app`).
- `bun run build` — builds all apps/packages.
- `bun run dev` — starts development tasks via Turborepo.
- `bun run infra:up` / `bun run infra:down` — starts/stops the local LGTM stack via `docker compose` only (`grafana/otel-lgtm:0.44.0`; Grafana at `http://localhost:3002`, OTLP gRPC `4317`, OTLP HTTP `4318`, Prometheus `9090`, Loki `3100`, Tempo `3200`).
- `bun run db:migrate` — applies local Supabase migrations (`supabase migration up`).

## Local Infrastructure Prerequisites

- **Docker Desktop** daemon must be running for `infra:up`, `infra:down`, and Supabase local.
- **Supabase CLI** must be installed for `supabase start`, `supabase stop`, `supabase status`, and `bun run db:migrate`.
- Supabase local is intentionally **separate** from `infra:up/down`: start it with `supabase start` (API `54321`, DB `54322`, Studio `54323`, Mailpit `54324`) and stop it with `supabase stop`. Run `bun run db:migrate` (`supabase migration up`) after `supabase start` to apply local migrations in `supabase/migrations/`.
- Playwright Chromium must be installed once on the dev machine (`node apps/app/node_modules/@playwright/test/cli.js install chromium`, or `bunx playwright install chromium`).

## Notes

- `bun run test:e2e` is self-contained: the API test boots the Nest application in-process via Supertest (no port required), and Playwright starts Vite automatically on `http://127.0.0.1:5174` via `webServer` and stops it when the run completes. No manually started servers are required.
- Prefer workspace-scoped runs when iterating (e.g., `bun run --filter api test`), but ensure final validation covers the impacted scope.
- For UI changes, also perform manual accessibility and responsive checks (keyboard navigation, focus states, mobile/tablet/desktop layout).
- Do not claim checks passed unless they were actually executed.
