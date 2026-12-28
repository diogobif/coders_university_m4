# Foundation Bootstrap (API + App + Local Infra)

Status: Implemented
Source: `.specs/000-foundation.md` original Template spec, `.docs/ARCHITECTURE.md`, `.docs/QA.md`, and user-confirmed decisions after rolling back the first foundation attempt.

## Scope

- **In:**
  - Create `@apps/api` (Nest.js, TypeScript, port 4000) and `@apps/app` (React + Vite, TypeScript, port 5173) as the only apps in the Bun/Turborepo workspace (`apps/*`, `packages/*`).
  - Delete the obsolete Next.js apps `apps/web`, `apps/docs`, the unused shared UI package `packages/ui`, and the now-unused `packages/eslint-config` package; clean unused libraries (Next.js, ESLint, Prettier, `@next/eslint-plugin-next`, Babel ESLint parser, and other dependencies no longer used after the cleanup).
  - Install and configure the full library stack declared in `.docs/ARCHITECTURE.md`: **OXLint, OXFmt, Lefthook, lint-staged**, Tailwind CSS, shadcn/ui, TanStack Query/Table/Chart, date-fns, bcrypt, Supabase client, Nest.js, Vitest, Supertest, Playwright.
  - Initialize Tailwind CSS and shadcn/ui config in `apps/app` aligned to the light-theme palette in `.docs/DESIGN.md`, keeping `/` as a simple page with only a "Hello World" title.
  - Establish the canonical root command contract wired through Turborepo: `code:fix`, `lint`, `format`, `types:check` (+ `check-types` alias), `test`, `test:e2e`, `build`, `dev`, `infra:up`, `infra:down`, `db:migrate`; configure Lefthook + lint-staged hooks for OXLint/OXFmt.
  - Implement minimal runnable baselines: API `GET /` returns a Hello World JSON response; app `/` renders a Hello World title; minimal Vitest unit/smoke tests plus Supertest (API) and Playwright (app) E2E smoke tests.
  - Define local development infrastructure: `docker-compose.yml` with a pinned `grafana/otel-lgtm` stack; `supabase/` config with an initial/no-op migration.
  - Align `.docs/ARCHITECTURE.md`, `.docs/QA.md`, and `.docs/AGENTS.md` / `.docs/DESIGN_SYSTEM.md` with the implemented stack and single-web-app topology; record meaningful decisions in `.adrs/`.
- **Out:**
  - Product/business features (agents, connectors, ingestion, auth flows, product UI beyond the Hello World title).
  - Any API client, Vite proxy, or data fetching in `apps/app` — `apps/app` will consume `apps/api` in a future feature spec.
  - Git-hook CI/CD pipelines, deployment configuration, production observability wiring, or tooling migrations beyond OXLint/OXFmt/Lefthook/lint-staged.
  - Real product database schema, RLS policies, or seed data beyond an initial/no-op migration.
- **Affected areas:** `@apps/api` (new), `@apps/app` (new), `apps/web` (deleted), `apps/docs` (deleted), `packages/ui` (deleted), `packages/eslint-config` (deleted), `packages/typescript-config`, root `package.json`, `turbo.json`, `bun.lock`, `docker-compose.yml` (new), `supabase/` (new), `.docs/ARCHITECTURE.md`, `.docs/QA.md`, `.docs/AGENTS.md`, `.docs/DESIGN_SYSTEM.md`, `.adrs/` (new ADRs).

## Context

- **Current state (repo):** Bun + Turborepo starter (`b87f321`) with Next.js `apps/web` (3000) and `apps/docs` (3001), shared `packages/ui`, `packages/eslint-config` (ESLint/Babel/Next.js), `packages/typescript-config`, and root scripts `build`, `dev`, `lint`, `format`, `check-types`. Pre-existing untracked user work remains intact: `.docs/` (English architecture/business/design/QA/rules docs), project skills in `.agents/skills/`, `.vscode/settings.json`, `skills-lock.json`, `.specs/_template.md`. No `apps/api`, `apps/app`, `docker-compose.yml`, or `supabase/`.
- **Relevant docs:** `.docs/ARCHITECTURE.md` (declared stack: OXLint, OXFmt, Lefthook, lint-staged; React, TypeScript, Tailwind, shadcn/ui, date-fns, TanStack Query/Table/Chart, Vitest, Playwright; Nest.js, Supabase, bcrypt, Vitest, Supertest; Vercel/Supabase/Grafana LGTM infra), `.docs/BUSINESS.md` (role-based AI agents consuming external context), `.docs/DEVELOPMENT.md` (vertical slices, layered boundaries, TDD, a11y, responsiveness), `.docs/DESIGN.md` (light theme only; Linen `#FFF1E6`, Parchment `#F0EFEB`, Powder Blue `#99C1DE`), `.docs/DESIGN_SYSTEM.md` (shadcn/ui base), `.docs/QA.md` (required checks), `.docs/RULES.md` (plan before coding, ADRs, delivery report).
- **Assumptions:**
  - Bun, Docker Desktop daemon, and Supabase CLI are available locally; Playwright Chromium is installed once (`node apps/app/node_modules/@playwright/test/cli.js install chromium`).
  - `apps/app` uses port `5173`, `apps/api` uses port `4000`; Grafana LGTM uses `3002` with standard LGTM ports (`4317`, `4318`, `9090`, `3100`, `3200`); Supabase local uses CLI defaults (`54321`–`54324`).
  - `grafana/otel-lgtm` is pinned to a specific version tag (not `latest`), chosen at implementation time and recorded in `docker-compose.yml` and ADRs.
  - Nest.js DI requires `design:paramtypes` decorator metadata; if Bun's transpiler does not emit it, `apps/api` compiles with `tsc` to CommonJS `dist/` and runs with `node dist/main.js`.
  - Local Supabase is managed by the Supabase CLI (`supabase start`/`supabase stop`), separate from Docker Compose; `docker-compose.yml` defines only the LGTM stack.

## Business necessity

The product is a platform for role-specific AI agents that consume external business context (`.docs/BUSINESS.md`). Before any agent, connector, or ingestion feature can be built, the monorepo needs a working, verifiable foundation: one API, one web app, the declared shared libraries installed and configured, consistent OXLint/OXFmt/hook quality gates, and reliable local infrastructure for persistence/auth/storage and observability. Without it, every feature slice would repeat setup decisions, commands would drift, unused Next.js/ESLint tooling would linger, and regressions would be harder to detect.

## Acceptance Criteria

- [x] **Workspace topology:** `apps/api`, `apps/app` are Bun workspace members under `apps/*`; `apps/web`, `apps/docs`, `packages/ui`, and `packages/eslint-config` no longer exist. `bun install` exits 0; `Get-ChildItem apps -Name` → `api`, `app`; `Get-ChildItem packages -Name` → `typescript-config`.
- [x] **Unused libraries cleaned:** no Next.js, `@repo/ui`, ESLint, or Prettier packages/config remain active; no `@next/eslint-plugin-next`, `@babel/eslint-parser`, `eslint-config-prettier`, `eslint-plugin-only-warn`, `eslint-plugin-react-hooks`, `eslint-plugin-turbo` dependencies remain.
- [x] **Declared stack installed:** `oxlint`, `oxfmt`, `lefthook`, `lint-staged`, Tailwind CSS, shadcn/ui config, `@tanstack/react-query`, `@tanstack/react-table`, `@tanstack/react-charts` (or equivalent declared TanStack charting package), `date-fns`, `bcrypt`, Supabase client (`@supabase/supabase-js`), Nest.js, Vitest, Supertest, Playwright are installed in the appropriate workspace(s) and `bun install` reports no resolution errors.
- [x] **API hello world (happy path):** `bun run --filter api dev` starts Nest.js on port `4000` (or documented env override); `curl http://localhost:4000/` returns HTTP 200 with JSON `{ "message": "Hello World" }` and JSON `Content-Type`.
- [x] **App hello world (happy path):** `bun run --filter app dev` starts Vite on port `5173` (or next available port); `/` renders a visible "Hello World" heading/title, with Tailwind + shadcn/ui config initialized and light-theme palette from `.docs/DESIGN.md`; no API client or data fetching.
- [x] **Lint/format/hooks:** `bun run code:fix` runs `oxlint --fix` across the workspace and exits 0; `bun run lint` runs check-only `oxlint` and exits 0; `bun run format` runs `oxfmt`; Lefthook + lint-staged configs exist and invoke OXLint/OXFmt on staged files.
- [x] **Typecheck & build:** `bun run types:check` and `bun run check-types` exit 0; `bun run build` builds `apps/api` and `apps/app` and exits 0.
- [x] **Tests:** `bun run test` runs Vitest with at least 1 passing smoke/unit test in `apps/api` and 1 in `apps/app`; `bun run test:e2e` runs Supertest (`GET /` Hello World JSON) and Playwright (`/` Hello World heading) and exits 0 without manually started servers.
- [x] **Infra (LGTM) up/down:** `docker-compose.yml` defines a pinned `grafana/otel-lgtm` service; `bun run infra:up` starts it and Grafana is reachable at `http://localhost:3002`; `bun run infra:down` stops/removes it.
- [x] **Supabase local & migrations:** `supabase/` contains local config and at least one initial/no-op migration; `supabase start` succeeds; `bun run db:migrate` (`supabase migration up`) exits 0 and `supabase migration list` shows the migration applied.
- [x] **Docs/ADRs alignment:** `.docs/ARCHITECTURE.md`, `.docs/QA.md`, `.docs/AGENTS.md`, `.docs/DESIGN_SYSTEM.md` describe OXLint/OXFmt/Lefthook/lint-staged as the current stack and `apps/app` as the sole web app; ADRs record the topology, command contract, and infra separation.
- [x] **Negative gates:** deliberately broken type/test/lint fails with non-zero exit code during implementation validation (broken state reverted before completion).

## What to do

1. **Clean obsolete workspace members and dependencies:** delete `apps/web`, `apps/docs`, `packages/ui`, and `packages/eslint-config`; remove unused ESLint/Prettier/Next.js dependencies and configs; regenerate `bun.lock` with `bun install`.
2. **Install the declared stack:** add OXLint, OXFmt, Lefthook, lint-staged, Tailwind CSS, shadcn/ui, TanStack Query/Table/Chart, date-fns, bcrypt, Supabase client, Nest.js, Vitest, Supertest, Playwright to the appropriate workspace manifests.
3. **Scaffold `apps/api` (Nest.js + TypeScript):** vertical-slice-ready structure (`src/modules/hello/interface/...`) implementing `GET /` → `{ "message": "Hello World" }`; configure `tsc` build/run if needed for Nest DI metadata.
4. **Scaffold `apps/app` (React + Vite + TypeScript):** simple `/` page with only a "Hello World" title; initialize Tailwind CSS + shadcn/ui (`components.json`, global CSS aligned to `.docs/DESIGN.md`), add TanStack Query provider/config and shared config references without product UI.
5. **Wire tooling & hooks:** root scripts (`code:fix`, `lint`, `format`, `types:check`, `check-types`, `test`, `test:e2e`, `build`, `dev`, `infra:up`, `infra:down`, `db:migrate`), `turbo.json` tasks, OXLint/OXFmt config, Lefthook + lint-staged config.
6. **Add tests:** Vitest smoke/unit for both apps; self-contained E2E via Supertest (in-process Nest) and Playwright (`webServer` auto-starts Vite).
7. **Add local infra:** `docker-compose.yml` with pinned `grafana/otel-lgtm`; `supabase/` config + initial/no-op migration.
8. **Align docs and ADRs:** update `.docs/ARCHITECTURE.md`, `.docs/QA.md`, `.docs/AGENTS.md`, `.docs/DESIGN_SYSTEM.md`; write ADRs for topology, command/lint contract, and infra separation.
9. **Validate:** execute every acceptance command, negative gates, and manual/responsive/a11y checks; report honestly.

## What not to do

- Do not implement product features, domain entities, connectors, agent workflows, auth flows, or endpoints beyond `GET /`.
- Do not add an API client, Vite proxy, or data fetching to `apps/app`; API consumption is a later feature spec.
- Do not reintroduce `apps/web`, `apps/docs`, `packages/ui`, Next.js, ESLint, or Prettier.
- Do not create real product database schema, RLS, auth policies, or seed data; only an initial/no-op migration.
- Do not couple `infra:up/down` to `supabase start/stop`.
- Do not add CI/CD or deployment configuration.
- Do not claim checks passed unless executed.

## Result

A clean foundation with one API (`apps/api`) and one web app (`apps/app`), the full declared library stack installed/configured, OXLint/OXFmt/Lefthook/lint-staged quality gates, and local LGTM + Supabase infra. `GET /` returns `{"message":"Hello World"}`, `/` renders a "Hello World" title, all canonical commands pass, and the repo is ready for the first real vertical-slice feature spec.

## Decisions & Open Questions

- **Decision:** Use OXLint + OXFmt + Lefthook + lint-staged as the current lint/format/hook stack; remove ESLint/Prettier. — *Rationale:* follows the user's architecture list literally and "clean not used libraries". ; *Impact:* `code:fix` = `oxlint --fix`, `lint` = check-only `oxlint`, `format` = `oxfmt`; shared ESLint config deps pruned.
- **Decision:** Delete `apps/web`, `apps/docs`, `packages/ui`, and `packages/eslint-config`; `apps/app` is the only web app and will consume `apps/api` in a future spec (no client/proxy now). — *Rationale:* user does not need the Next.js apps, a shared UI package with one UI, or ESLint config after migrating to OXLint. ; *Impact:* workspace contains only `api`, `app`, and `@repo/typescript-config`.
- **Decision:** Install and configure the full stack declared in `.docs/ARCHITECTURE.md`, including Tailwind + shadcn/ui init in `apps/app`, without implementing features. — *Rationale:* "install all the needed libraries following the architecture documentations" and "implement all the planned points". ; *Impact:* unused libraries/config until the first vertical slice.
- **Decision:** Two local infra mechanisms: `docker-compose.yml` (pinned `grafana/otel-lgtm`) with `infra:up/down`, and `supabase/` with `supabase start/stop` + `bun run db:migrate`. — *Rationale:* matches `supabase start` in the spec and avoids conflict with Supabase CLI. ; *Impact:* developers use explicit commands for each stack.
- **Decision:** Canonical command contract is `code:fix`, `lint`, `format`, `types:check` (+ `check-types` alias), `test`, `test:e2e`, `build`, `dev`, `infra:up`, `infra:down`, `db:migrate`; tests use Vitest + Supertest + Playwright. — *Rationale:* aligns `.docs/QA.md` with real scripts. ; *Impact:* root `package.json`, `turbo.json`, and `.docs/QA.md` updated together.
- **Open question:** Which exact `grafana/otel-lgtm` version tag should be pinned? — *Owner:* implementer at implementation time (record in `docker-compose.yml` and ADR; never `latest`).
- **Open question:** What contract should `apps/app` use to consume `apps/api` (REST base URL / Vite proxy / generated client / TanStack Query)? — *Owner:* product/tech lead, to be settled in a future feature spec.
