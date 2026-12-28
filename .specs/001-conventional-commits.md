# Conventional Commits Enforcement

Status: Implemented
Source: User request on 2026-12-27: "configure commitlint to run on the commit messages. we should use conventional-commits for the commit messages". Refined through an interview on the same day. A first implementation was made before this spec existed; it is the current state described under Context.

## Scope

- **In:**
  - Validate every local commit message against Conventional Commits using commitlint, run by Lefthook's `commit-msg` hook.
  - Use the standard conventional rule set, with the body and footer line length limits turned off.
  - Document the commit format for humans and coding agents.
- **Out:**
  - CI/CD pipelines, including a commit message check on pull requests.
  - Changelog generation, automated versioning, or release tooling.
  - An interactive commit prompt (e.g., Commitizen).
  - Rewriting existing history (`b87f321 Initial commit from create-turbo`).
- **Affected areas:** root `package.json`, `bun.lock`, `.commitlintrc.json`, `lefthook.yml`, `README.md`, `.docs/AGENTS.md`, `.docs/ARCHITECTURE.md`, `.docs/RULES.md`, `.adrs/0004-conventional-commits.md`. No changes to `apps/*` or `packages/*`.

## Context

- **Hooks:** Lefthook already runs `pre-commit` (lint-staged) and `pre-push` (`types:check` and `test`), see `.adrs/0002-lint-format-and-command-contract.md`. `bun install` installs the hooks through the `prepare` script.
- **Existing implementation (uncommitted):** `@commitlint/cli` and `@commitlint/config-conventional` 21.3.0, `.commitlintrc.json` extending the conventional config with no custom rules, a `commit-msg` hook running `bunx --no-install commitlint --edit {1}`, documentation updates, and ADR 0004.
- **Gap between that implementation and this spec:** the body and footer line length limits are still active, and `.docs/RULES.md` and ADR 0004 do not describe the length rules. ADR 0004 states "no custom rules", which this spec changes.
- **Observed behavior:** the installed hook accepted `feat(agents): add agent creation` and rejected `added some stuff` and `feature: add agents`. It took about 4 seconds per message when three checks ran in parallel.
- **Assumptions:** contributors commit from a clone where `bun install` has been run. The repository has no CI, and `.specs/000-foundation.md` excluded CI/CD.

## Business necessity

The platform will be built as a series of domain slices by humans and coding agents (`.docs/BUSINESS.md`, `.docs/DEVELOPMENT.md`). A consistent commit format shows what each change does and which area it affects, and keeps changelog automation possible later. Without enforcement, the format would depend on each contributor or agent remembering it.

## Acceptance Criteria

Accepted messages (the commit succeeds):

- [x] `feat(agents): add agent creation`
- [x] `feat: add agent creation` (no scope)
- [x] `feat(anything): add agent creation` (scope names are unrestricted)
- [x] A valid header with a body line longer than 100 characters.
- [x] A valid header with a `BREAKING CHANGE:` footer line longer than 100 characters.
- [x] A valid header with a `Co-Authored-By:` trailer.

Rejected messages (non-zero exit code, and no commit is created):

- [x] `added some stuff`, with output naming the missing type and subject.
- [x] `feature: add agents`, with output listing the allowed types.
- [x] A header longer than 100 characters, with output naming the header length rule.

Setup and documentation:

- [x] After `bun install` on a fresh clone, `.git/hooks/commit-msg` exists, and `bunx lefthook validate` exits 0.
- [x] `.docs/RULES.md` states the format, the 11 allowed types, that scopes are optional and unrestricted, and the 100-character header limit.
- [x] ADR 0004 records the two disabled rules and the local-only limitation.
- [x] `bun run lint`, `bunx oxfmt --check`, `bun run types:check`, `bun run test`, `bun run test:e2e`, and `bun run build` exit 0.

## What to do

1. Keep `@commitlint/cli` and `@commitlint/config-conventional` as exact-version root dev dependencies.
2. In `.commitlintrc.json`, keep extending `@commitlint/config-conventional` and disable `body-max-line-length` and `footer-max-line-length`.
3. Keep the existing `commit-msg` hook in `lefthook.yml`, which uses the locally installed commitlint.
4. Update `.docs/RULES.md` and ADR 0004 with the length rules. Confirm that `.docs/AGENTS.md`, `.docs/ARCHITECTURE.md`, and `README.md` are still accurate.
5. Verify every acceptance criterion with real commits in a temporary clone, so no test commits enter this repository.

## What not to do

- Do not add CI workflows, release tooling, or a commit prompt.
- Do not change the existing `pre-commit` or `pre-push` hooks.
- Do not rewrite existing commits.
- Do not restrict scopes or add custom rules other than the two disabled length rules.

## Result

Every commit made through the installed hook follows Conventional Commits, and an invalid message is rejected with an explanation. To verify manually in a temporary clone, try to commit with `added some stuff` (rejected), then with `chore: verify commit hook` (accepted).

## Decisions & Open Questions

- **Decision:** Use `@commitlint/config-conventional` with its default types. — *Rationale:* widely used and needs little maintenance. ; *Impact:* only `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style`, and `test` are accepted.
- **Decision:** Scopes are optional and unrestricted. — *Rationale:* no list to maintain. ; *Impact:* the same area may appear under different scope names; this is an accepted trade-off.
- **Decision:** Keep the 100-character header limit. — *Rationale:* headers stay readable in `git log --oneline` and on GitHub. ; *Impact:* longer headers are rejected.
- **Decision:** Disable the body line length limit. — *Rationale:* avoids rejecting long agent-written paragraphs and pasted logs over formatting alone. ; *Impact:* one rule override in `.commitlintrc.json`.
- **Decision:** Disable the footer line length limit. — *Rationale:* same as for the body. ; *Impact:* a second rule override in `.commitlintrc.json`.
- **Decision:** Enforce locally only. — *Rationale:* the repository has no CI, and adding it is separate work. ; *Impact:* `git commit --no-verify`, clones without installed hooks, and commits made on GitHub's website bypass the check. A future CI spec should include a commit message check.
- **Open questions:** None.
