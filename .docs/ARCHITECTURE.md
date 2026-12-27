# Architecture

## Overview

This repository is a TypeScript monorepo managed with Turborepo and Bun workspaces. It contains a single Nest.js API (`apps/api`) and a single React + Vite web app (`apps/app`), and it is evolving toward a platform for role-based AI agents with external data integrations. `apps/app` is the sole client surface and will consume `apps/api` in a future feature spec.

## Repository Structure

- `apps/api` — Nest.js API (package `api`, port 4000); `GET /` returns `{"message":"Hello World"}`.
- `apps/app` — React + Vite web app (package `app`, port 5173); `/` renders a "Hello World" heading. Future home of the UI that consumes `apps/api`.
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
- **Git hooks:** Lefthook + lint-staged (`pre-commit`: OXLint/OXFmt on staged files; `pre-push`: `types:check` and `test`; `commit-msg`: commitlint with `@commitlint/config-conventional`)

### Frontend

- **Framework:** React + Vite (single web app, `apps/app`; no shared UI package)
- **Styling:** Tailwind CSS v4
- **UI primitives:** shadcn/ui (`components.json` initialized in `apps/app`)
- **Data fetching/state:** TanStack Query
- **Tables:** TanStack Table
- **Charts:** TanStack Charts (`@tanstack/react-charts`)
- **Dates:** date-fns
- **Utilities:** clsx, tailwind-merge, class-variance-authority, lucide-react
- **Unit/integration tests:** Vitest
- **E2E tests:** Playwright

### Backend

- **API framework:** Nest.js (`apps/api`, compiled with `tsc` to CommonJS `dist/` and run with `node dist/main.js`)
- **Auth/DB/Storage:** Supabase (`@supabase/supabase-js`)
- **Password hashing:** bcrypt
- **Unit/integration tests:** Vitest
- **E2E/API tests:** Supertest

### Infrastructure

- **Hosting (target):** Vercel (web/api)
- **Database:** PostgreSQL (Supabase local via `supabase start`, remote target TBD)
- **Auth:** Supabase Auth
- **File storage:** Supabase Storage
- **Observability:** Grafana LGTM stack (logs, traces, metrics) — local `docker-compose.yml` (`grafana/otel-lgtm:0.44.0`), managed with `infra:up` / `infra:down`

## Architectural Principles

- **Domain-oriented vertical slices:** organize code by domain (e.g., agents, connectors, documents, accounts) rather than by technical layer only.
- **Layered boundaries within slices:**
  - **Application:** use cases and orchestration.
  - **Domain:** entities, value objects, and domain services.
  - **Infrastructure:** concrete implementations (repositories, queues, messaging, external APIs).
  - **Interface:** HTTP handlers/endpoints/controllers and transport adapters.
- **Shared module:** cross-cutting, reusable code lives in a dedicated shared module (e.g., `src/modules/shared`) when applicable. With one UI, UI components live directly in `apps/app`; there is no shared UI package.

## Current State vs. Target State

- **Current state:** One API (`apps/api`, Nest.js) and one web app (`apps/app`, React + Vite) on the Hello World baseline, with the full declared library stack installed/configured, local LGTM Compose definition, and Supabase local config with an initial no-op migration. See `.adrs/0001-single-app-topology.md`, `.adrs/0002-lint-format-and-command-contract.md`, and `.adrs/0003-local-infra-separation.md`.
- **Target state:** Full product platform described in `BUSINESS.md` with agent management, external connectors, backend services, `apps/app` consuming `apps/api`, and observability.

When implementing features, prefer decisions that move the codebase toward the target architecture without adding unnecessary complexity for the current scope.
