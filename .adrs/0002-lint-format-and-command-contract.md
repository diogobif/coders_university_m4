# ADR 0002: OXLint, OXFmt, Lefthook, and Canonical Command Contract

Status: Accepted

## Context

`.docs/ARCHITECTURE.md` declares OXLint (lint), OXFmt (format), Lefthook (git hooks), and lint-staged (format on `git add`). The starter's ESLint/Prettier setup is unused once those tools are adopted. `.docs/QA.md` requires a stable set of root commands.

## Decision

- Use OXLint and OXFmt as the current lint/format stack; remove ESLint, Prettier, and `packages/eslint-config`.
- Root scripts wired via Turborepo: `code:fix` (`oxlint --fix`), `lint` (check-only `oxlint`), `format` (`oxfmt`), `types:check` / `check-types`, `test` (Vitest), `test:e2e` (Supertest + Playwright), `build`, `dev`.
- Lefthook `pre-commit` runs `lint-staged` (`oxlint --fix --max-warnings 0` + `oxfmt --no-error-on-unmatched-pattern` on staged files, so commits that contain only format-ignored files, such as `.specs/`, are not rejected); `pre-push` runs `bun run types:check && bun run test`.
- OXLint enables `correctness`, `suspicious`, and `perf` categories plus TypeScript, React, JSX a11y, import, Vitest, and Node plugins, with settings for Nest.js decorated classes, side-effect imports, and React's automatic JSX runtime.

## Consequences

- Fast, unified quality gates matching the declared architecture; fewer rules than the removed ESLint plugin set, mitigated by OXLint presets and strict `--max-warnings 0`.
- Developers must have Lefthook hooks installed (`bun install` runs `lefthook install` via `prepare`).
