# Agent Guide

This file is the entry point for coding agents working in this repository. Read it first, then open the referenced documents as needed.

## Required Context

- Read `ARCHITECTURE.md` for the technical stack and system boundaries.
- Read `BUSINESS.md` for product context and domain goals.
- Read `DESIGN.md` and `DESIGN_SYSTEM.md` before any UI work.
- Read `DEVELOPMENT.md` for engineering standards.
- Read `QA.md` for validation commands.
- Read `RULES.md` for workflow and delivery requirements.

## Working Rules

1. Before changing any UI, load and follow the `frontend-design` and `web-design-guidelines` skills.
2. Always understand the task context and load relevant domain/technology skills before implementing (e.g., PostgreSQL, Nest.js, React, copywriting).
3. Keep changes consistent with the existing monorepo structure and conventions.
4. Prefer small, verifiable changes. Do not introduce unrelated refactors.

## Project Workflow Skills

- `breakdown-specs` — splits a broad prompt into small, ordered Draft specs in `.specs/`, after the user approves the list. Use when a request covers several features.
- `create-spec` — turns a prompt into a refined spec in `.specs/` using `.specs/_template.md`. Use when starting new work with no spec yet.
- `refine-spec` — sharpens an existing spec in `.specs/` through a focused interview and a template-compliant rewrite. Use before planning or implementing.
- `feature-concept` — deep interview that resolves ambiguity and writes `./.plans/[spec-file-name]-plan.md`. Use before planning or implementing any feature.
- `implement-me` — executes a named spec end to end: reads this guide, refines the spec if it is still a Draft, runs `feature-concept`, implements in vertical slices, validates, reports, and runs `commit-and-push`.
- `orchestrate-me` — implements a range of specs (`/orchestrate-me 005-010`) with one background subagent per spec, each in its own worktree and branch. Settles all decisions first; dependent specs wait for the ones they need. Use for several specs at once.
- `commit-and-push` — reviews pending changes, proposes a branch and Conventional Commits messages that credit Claude in plain text, then commits and pushes after one approval. Runs at the end of every spec, or on request.

## Project Snapshot

- Monorepo: Turborepo + Bun workspaces (`apps/*`, `packages/*`).
- Current apps: `apps/api` (Nest.js, port 4000), `apps/app` (React + Vite, port 5173 — the single web app, which will consume `apps/api` in a future spec).
- Shared packages: `packages/typescript-config`.
- Tooling: OXLint, OXFmt, Lefthook + lint-staged + commitlint (Conventional Commits); local infra via `docker-compose.yml` (LGTM) and `supabase/` (CLI).
- Primary language: TypeScript.

## Reference Documents

- `ARCHITECTURE.md` — architecture and technology decisions.
- `BUSINESS.md` — product and business context.
- `DESIGN.md` — visual direction and color palette.
- `DESIGN_SYSTEM.md` — UI component foundation.
- `DEVELOPMENT.md` — coding standards and engineering practices.
- `QA.md` — required quality checks.
- `RULES.md` — process rules, planning, and delivery expectations.
