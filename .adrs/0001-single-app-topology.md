# ADR 0001: Single API and Single Web App Topology

Status: Accepted

## Context

The Turborepo starter shipped with two Next.js apps (`apps/web`, `apps/docs`), a shared UI package (`packages/ui`), and an ESLint config package. The foundation spec calls for a new Nest.js API (`@apps/api`) and a new React + Vite app (`@apps/app`), and asks to clean unused libraries. There is only one UI surface, and `apps/app` will consume `apps/api` in a future feature spec.

## Decision

- Keep only `apps/api` (Nest.js, port 4000) and `apps/app` (React + Vite, port 5173), plus `packages/typescript-config`.
- Delete `apps/web`, `apps/docs`, `packages/ui`, and `packages/eslint-config`.
- Keep UI components in `apps/app` until a second UI surface exists; do not add an API client or Vite proxy in this foundation.
- Compile `apps/api` with `tsc` to CommonJS `dist/` and run `node dist/main.js` so Nest.js DI decorator metadata (`design:paramtypes`) is emitted reliably.

## Consequences

- Smaller dependency graph and lockfile; no stale Next.js/ESLint/shared-UI packages.
- `apps/app` cannot call `apps/api` yet; consumption contract will be decided in a future feature spec.
- Adding a second UI later can reintroduce a shared UI package if justified.
