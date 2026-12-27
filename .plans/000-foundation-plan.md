# Foundation Bootstrap (API + App + Local Infra) — Implementation Plan

Source spec: `.specs/000-foundation.md`
Status: Approved

## Objective

Give the monorepo a clean, verifiable foundation for future vertical slices: one Nest.js API (`apps/api`, port 4000) returning `{"message":"Hello World"}` on `GET /`, one React + Vite web app (`apps/app`, port 5173) rendering a "Hello World" title on `/` with Tailwind + shadcn/ui initialized, the full library stack declared in `.docs/ARCHITECTURE.md` installed and configured, OXLint/OXFmt/Lefthook/lint-staged quality gates replacing ESLint/Prettier, and local LGTM + Supabase infrastructure. Obsolete Next.js apps, the shared UI package, and unused ESLint config/dependencies are removed. No product features are implemented.

## Success Criteria

- `bun install` exits 0; `apps` = `api`, `app`; `packages` = `typescript-config`. `apps/web`, `apps/docs`, `packages/ui`, `packages/eslint-config` are gone.
- No ESLint, Prettier, Next.js, `@repo/ui`, `@next/eslint-plugin-next`, or Babel ESLint parser packages/configs remain.
- Full declared stack installed: `oxlint`, `oxfmt`, `lefthook`, `lint-staged`, Tailwind CSS, shadcn/ui config, TanStack Query/Table/Chart, `date-fns`, `bcrypt`, `@supabase/supabase-js`, Nest.js, Vitest, Supertest, Playwright.
- `bun run code:fix` (`oxlint --fix`), `bun run lint` (check-only `oxlint`), `bun run format` (`oxfmt`), `bun run types:check`, `bun run check-types`, `bun run test`, `bun run test:e2e`, `bun run build`, `bun run dev` all exit 0.
- Lefthook config installs `pre-commit` (`lint-staged` → `oxlint --fix` + `oxfmt` on staged files) and `pre-push` (`bun run types:check && bun run test`).
- API `GET http://localhost:4000/` → HTTP 200 JSON `{"message":"Hello World"}`; app `/` renders a visible "Hello World" title with accessible, responsive markup and no API client/proxy.
- `bun run infra:up` → Grafana reachable at `http://localhost:3002`; `bun run infra:down`; `supabase start` + `bun run db:migrate` applies an initial/no-op migration.
- `.docs/ARCHITECTURE.md`, `.docs/QA.md`, `.docs/AGENTS.md`, `.docs/DESIGN_SYSTEM.md` state OXLint/OXFmt/Lefthook/lint-staged as current and describe the single-web-app topology; ADRs recorded in `.adrs/`.

## Scope

- **In:** deleting obsolete apps/packages and unused libraries; installing the full declared stack; scaffolding `apps/api` and `apps/app` hello-world baselines; initializing Tailwind + shadcn/ui config in `apps/app`; wiring root scripts/Turborepo/OXLint/OXFmt/Lefthook/lint-staged; Vitest + Supertest + Playwright smoke gates; `docker-compose.yml` (pinned `grafana/otel-lgtm`) and `supabase/` config + initial/no-op migration; docs/ADR updates.
- **Out (non-goals):** product features, agents/connectors/ingestion/auth flows, API client/Vite proxy/data fetching in `apps/app`, real DB schema/RLS/seeds, CI/CD or deployment config, reintroducing Next.js/ESLint/Prettier/`@repo/ui`.

## Decisions & Assumptions

- **OXLint + OXFmt + Lefthook + lint-staged** are the current lint/format/hook stack — follows the user's architecture list literally and "clean not used libraries"; ESLint/Prettier deps and `packages/eslint-config` are deleted. **ADR candidate:** `.adrs/0002-lint-format-and-command-contract.md`.
- **Single web app topology:** delete `apps/web`, `apps/docs`, `packages/ui`; `apps/app` is the sole UI and will consume `apps/api` in a future spec (no client/proxy now). **ADR candidate:** `.adrs/0001-single-app-topology.md`.
- **Full declared stack installed/configured now**, including Tailwind + shadcn/ui config aligned to `.docs/DESIGN.md`, without feature implementation — honours "install all the needed libraries following the architecture documentations" and "implement all the planned points".
- **Two local infra mechanisms:** `docker-compose.yml` (pinned `grafana/otel-lgtm`, Grafana `3002`, LGTM ports `4317`/`4318`/`9090`/`3100`/`3200`) with `infra:up/down` wrapping Compose only; `supabase/` managed via `supabase start/stop` and `bun run db:migrate` (`supabase migration up`). **ADR candidate:** `.adrs/0003-local-infra-separation.md`.
- **Canonical root command contract** wired through Turborepo with `lint`/`check-types` compatibility aliases; pre-commit and pre-push hooks as locked; tests = Vitest (both apps), Supertest (API), Playwright (app).
- **Assumptions:** Bun, Docker Desktop daemon, Supabase CLI installed; Playwright Chromium installed once; Nest.js DI may require `tsc` → CommonJS `dist/` + `node dist/main.js` if Bun does not emit `design:paramtypes`; `grafana/otel-lgtm` tag chosen at implementation time (not `latest`).

## Architecture Impact

- **Domain slice(s):** none (foundation); `apps/api/src/modules/hello/interface/` follows vertical-slice/interface-layer convention for future slices.
- **Layers touched:** interface (`GET /` controller, `/` page); tooling/config/infra only — no application/domain/infrastructure product layers.
- **Shared module changes:** delete `packages/ui` and `packages/eslint-config`; retain `@repo/typescript-config` with node/vite configs. UI components will live in `apps/app` until a second UI surface exists.
- **Contracts:** API `GET /` → `{"message":"Hello World"}` (JSON, 200); app `/` → "Hello World" title. `apps/app` does not call `apps/api` yet.

## Implementation Slices

1. **Clean obsolete workspace members and unused libraries**
   - Changes: delete `apps/web`, `apps/docs`, `packages/ui`, `packages/eslint-config`; prune ESLint/Prettier/Next.js root dependencies; regenerate `bun.lock` via `bun install`.
   - Acceptance criteria: `bun install` exits 0; only `api`, `app` apps and `typescript-config` package remain; no ESLint/Prettier/Next.js deps or configs.
   - Tests: `bun install`, directory listing, dependency grep.

2. **Install full declared stack + wire OXLint/OXFmt/Lefthook/lint-staged**
   - Changes: root and workspace manifests; OXLint/OXFmt configs; `lefthook.yml` + `lint-staged` config; root scripts (`code:fix`, `lint`, `format`, `types:check`, `check-types`, `test`, `test:e2e`, `build`, `dev`, `infra:up`, `infra:down`, `db:migrate`) and `turbo.json`; install Nest.js, React/Vite, Tailwind, shadcn/ui deps, TanStack Query/Table/Chart, date-fns, bcrypt, `@supabase/supabase-js`, Vitest, Supertest, Playwright.
   - Acceptance criteria: `bun install` clean; `bun run code:fix`/`lint`/`format` run OXLint/OXFmt with zero warnings; hooks configured for pre-commit and pre-push; `.docs/QA.md` reflects actual commands.
   - Tests: run `code:fix`, `lint`, `format` and check hook config validity (`lefthook validate` if available).

3. **Scaffold `apps/api` (Nest.js hello world + Vitest/Supertest)**
   - Changes: `apps/api` package/manifest, `tsconfig` files, `src/main.ts`, `src/modules/hello/interface/hello.controller.ts` (+ spec), `e2e/hello.e2e-spec.ts`, Vitest configs.
   - Acceptance criteria: `GET /` returns 200 JSON `{"message":"Hello World"}`; `bun run --filter api build`/`code:fix`/`types:check`/`test`/`test:e2e` exit 0.
   - Tests: Vitest controller unit test; Supertest in-process E2E test.

4. **Scaffold `apps/app` (React + Vite hello world + Tailwind/shadcn init + Vitest/Playwright)**
   - Changes: `apps/app` package/manifest, Vite/TS/Vitest/Playwright configs, `src/App.tsx` (+ test), `src/styles.css`, `index.html`, `components.json`, Tailwind config/CSS variables, TanStack Query provider/setup, `e2e/home.spec.ts`.
   - Acceptance criteria: `/` shows a visible "Hello World" title; light-theme palette from `.docs/DESIGN.md`; keyboard-accessible, responsive (desktop/tablet/mobile), no horizontal overflow; no API client/proxy; `bun run --filter app build`/`code:fix`/`types:check`/`test`/`test:e2e` exit 0.
   - Tests: Vitest component smoke; Playwright browser smoke with auto-started Vite via `webServer`.

5. **Local infra definitions**
   - Changes: `docker-compose.yml` (pinned `grafana/otel-lgtm`), `supabase/` config + initial/no-op migration.
   - Acceptance criteria: `infra:up` → Grafana HTTP 200 on `localhost:3002`, `infra:down` stops it; `supabase start` + `bun run db:migrate` applies the migration.
   - Tests: curl Grafana; `supabase status`, `supabase migration list`.

6. **Docs, ADRs, and full validation**
   - Changes: `.docs/ARCHITECTURE.md`, `.docs/QA.md`, `.docs/AGENTS.md`, `.docs/DESIGN_SYSTEM.md`, README if needed; `.adrs/0001..0003`.
   - Acceptance criteria: no stale ESLint/Next.js/`apps/web`/`apps/docs`/`@repo/ui` references as current; every canonical command and infra/DB command exits 0; negative gates (broken lint/type/test) fail with non-zero exit.
   - Tests: full `.docs/QA.md` contract + negative gate smoke + manual QA.

## Validation

- **Automated:** `bun install`, `code:fix`, `lint`, `format`, `types:check`, `check-types`, `test` (≥1 per app), `test:e2e` (Supertest + Playwright), `build`, `infra:up`/`infra:down` (Grafana HTTP 200), `supabase start` + `db:migrate` + `supabase migration list`, negative gate checks.
- **Manual QA:** curl `http://localhost:4000/` → `{"message":"Hello World"}`; open `http://localhost:5173/` → "Hello World" title with focusable skip link, no overflow at 1280×800, 768×1024, 360×640; verify hooks trigger on a staged file; verify `.docs/` and `.adrs/` accuracy.

## Risks & Open Questions

- **OXLint rule coverage:** fewer rules than ESLint's Babel/react-hooks/turbo plugins; mitigate with recommended OXLint presets (typescript, react, unicorn as appropriate) and keep `--max-warnings 0` equivalent strictness.
- **`@tanstack/react-charts` availability/version:** verify package name against npm during install; substitute the current TanStack charting package if renamed, and record choice.
- **Nest.js DI under Bun:** if `design:paramtypes` metadata is missing, compile with `tsc` to CommonJS `dist/` and run `node dist/main.js` (documented in ADR 0001).
- **Open question:** exact pinned `grafana/otel-lgtm` version tag — owner: implementer at implementation time.
- **Open question:** `apps/app` → `apps/api` consumption contract — owner: product/tech lead, deferred to a future feature spec.
