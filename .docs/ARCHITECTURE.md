# Architecture

## Overview

This repository is a TypeScript monorepo managed with Turborepo and Bun workspaces. It contains a single Nest.js API (`apps/api`) and a single React + Vite web app (`apps/app`), and it is evolving toward a platform for role-based AI agents with external data integrations. `apps/app` is the sole client surface and calls `apps/api`.

## Repository Structure

- `apps/api` — Nest.js API (package `api`, port 4000). Every endpoint is under `/api/v1`.
- `apps/app` — React + Vite web app (package `app`, port 5173). Vite forwards `/api` to `apps/api`, so the browser uses one address.
- `packages/typescript-config` — shared TypeScript configs (`@repo/typescript-config`).
- `docker-compose.yml` — local Grafana LGTM observability stack.
- `supabase/` — local Supabase config and migrations, managed by the Supabase CLI.
- `.docs/` — project documentation for humans and coding agents.

## Technology Stack

### Tooling

- **Package manager/runtime:** Bun
- **Monorepo:** Turborepo
- **Language:** TypeScript 7 (Go)
- **Linting:** OXLint (`oxlint`, `--fix` for `code:fix`, check-only for `lint`)
- **Formatting:** OXFmt (`oxfmt`)
- **Git hooks:** Lefthook + lint-staged (`pre-commit`: OXLint/OXFmt on staged files; `pre-push`: `check-types` and `test`; `commit-msg`: commitlint with `@commitlint/config-conventional`)

### Frontend

- **Framework:** React + Vite (single web app, `apps/app`; no shared UI package)
- **Styling:** Tailwind CSS v4
- **UI primitives:** shadcn/ui (`components.json` initialized in `apps/app`)
- **Routing:** TanStack Router (routes defined in `apps/app/src/router.tsx`)
- **Forms:** React Hook Form + Zod
- **Data fetching/state:** TanStack Query
- **Tables:** TanStack Table
- **Charts:** TanStack Charts (`@tanstack/react-charts`)
- **Dates:** date-fns
- **Utilities:** clsx, tailwind-merge, class-variance-authority, lucide-react
- **Unit/integration tests:** Vitest
- **E2E tests:** Playwright

### Backend

- **API framework:** Nest.js (`apps/api`, compiled with `tsc` to CommonJS `dist/` and run with `node dist/main.js`)
- **Authentication:** Supabase Auth keeps accounts, passwords, and the tokens of email links. Only `apps/api` calls it, through `IdentityProvider`, with an in-memory version in tests (`.adrs/0013-supabase-auth.md`)
- **Sessions:** a random token in an `HttpOnly` cookie, checked in the database on every private request, with one active session per user (`.adrs/0010-cookie-sessions.md`)
- **Database access:** Drizzle over a direct `pg` connection (`.adrs/0007-drizzle-and-pglite.md`)
- **Validation:** Zod
- **Email:** `EmailService`, with the Mailtrap Sandbox in development and Resend in production (`.adrs/0008-email-service.md`)
- **Background work:** `BackgroundTasks` runs work after the response, in the same process, such as sending password reset emails (`.adrs/0011-emails-after-the-response.md`)
- **Files:** `StorageService`, with Supabase Storage in development and production and an in-memory version in tests
- **Unit/integration tests:** Vitest
- **E2E/API tests:** Supertest, with PGlite as an in-memory Postgres

### Infrastructure

- **Hosting (target):** Vercel (web/api)
- **Accounts:** Supabase Auth, closed to direct sign-ups. `app.users` has only the profile
- **Database:** PostgreSQL (Supabase local via `infra:up`, remote target TBD)
- **File storage:** Supabase Storage, in the private bucket `user-files`. The browser sends and downloads files with temporary addresses from the API (`.adrs/0012-file-storage.md`)
- **Observability:** Grafana LGTM stack (logs, traces, metrics) — local `docker-compose.yml` (`grafana/otel-lgtm:0.44.0`), managed with `infra:up` / `infra:down`

## Architectural Principles

- **Domain-oriented vertical slices:** organize code by domain (e.g., agents, connectors, documents, accounts) rather than by technical layer only.
- **Layered boundaries within slices:**
  - **Application:** use cases and orchestration.
  - **Domain:** entities, value objects, and domain services.
  - **Infrastructure:** concrete implementations (repositories, queues, messaging, external APIs).
  - **Interface:** HTTP handlers/endpoints/controllers and transport adapters.
- **Shared module:** cross-cutting, reusable code lives in a dedicated shared module (e.g., `src/modules/shared`) when applicable. With one UI, UI components live directly in `apps/app`; there is no shared UI package.

## Access Control

- **API:** every endpoint requires an active session unless it is marked with `@Public()`. Requests that change data are accepted only from the web app's address.
- **Web app:** pages under `/app` check the session before they are shown. This is for convenience; the API protects the data. A 401 from any private request made with TanStack Query leads to `/auth/sign-in`.

## Current State vs. Target State

- **Current state:** One API (`apps/api`, Nest.js) and one web app (`apps/app`, React + Vite) with sign-up, account confirmation, sign-in, sign-out, password reset, sessions, and an empty private home page, private file storage in the API (without a page yet), a local LGTM Compose definition, and a local Supabase database. Decisions are recorded in `.adrs/`.
- **Target state:** Full product platform described in `BUSINESS.md` with agent management, external connectors, backend services, and observability.

When implementing features, prefer decisions that move the codebase toward the target architecture without adding unnecessary complexity for the current scope.
