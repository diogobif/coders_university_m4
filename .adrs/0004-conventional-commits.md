# ADR 0004: Conventional Commits Enforced by Commitlint

Status: Accepted

## Context

Commit messages had no agreed format or automated check. Lefthook already manages the repository's git hooks (ADR 0002).

## Decision

- Commit messages follow Conventional Commits: `type(optional-scope): description`.
- Lefthook's `commit-msg` hook runs commitlint with `@commitlint/config-conventional` (`.commitlintrc.json`), using its default types and 100-character header limit.
- `body-max-line-length` and `footer-max-line-length` are disabled, so long paragraphs and pasted logs are not rejected over formatting alone.
- Scopes are optional and unrestricted.

## Consequences

- Commits with a non-conforming message are rejected locally; `git commit --no-verify`, clones without installed hooks, and commits made on GitHub's website bypass the check. A future CI spec should include it.
- The same area may appear under different scope names; this is an accepted trade-off.
