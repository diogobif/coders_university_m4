# ADR 0005: One Branch per Spec, Pushed After Approval

Status: Accepted

## Context

Work is delivered spec by spec, but nothing defined when it is committed or where it is pushed. A push cannot be cleanly undone, and coding agents do most of the implementation.

## Decision

- The `commit-and-push` skill commits and pushes finished work. `implement-me` runs it after validation passes and the delivery report is shown.
- Each spec gets its own branch, `<type>/<spec-name>`. Agents never commit to or push `main`; the user merges.
- The user approves the branch, files, and messages once, before anything changes. ADR 0009 defines an exception for specs implemented in parallel.
- Commits name the Claude model that did the work in a plain-text line, such as `Co-authored with Claude Opus 5.6`. `Co-Authored-By:` trailers are not used, because GitHub shows them as a second author and the user must be the only one.
- Skipping hooks, amending, rebasing, and force-pushing are not allowed. Suspected secrets and generated files are held back.

## Consequences

- Every feature can be reviewed or dropped before it reaches `main`, at the cost of one approval and one merge per spec.
- The user pushes `main` to a new remote once, because the skill does not.
- The policy is written as instructions for agents, not enforced by git; branch protection on the remote would enforce it.
- Secret detection relies on the agent's review, not on a scanner.
