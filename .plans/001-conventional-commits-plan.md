# Conventional Commits Enforcement — Implementation Plan

Source spec: `.specs/001-conventional-commits.md`
Status: Approved

## Objective

Bring the existing commitlint setup in line with the approved spec: every local commit message is checked against Conventional Commits, with no length limit on body and footer lines. Then prove it with real commits in a temporary clone.

## Success Criteria

- Commits with a valid type, any or no scope, and a header of up to 100 characters succeed, including those with body or footer lines over 100 characters.
- Commits with no type, an unknown type, or a header over 100 characters are rejected with an explanation, and no commit is created.
- A fresh clone has the `commit-msg` hook after `bun install`.
- `.docs/RULES.md` and ADR 0004 match `.commitlintrc.json`.

## Scope

- **In:** two rule overrides in `.commitlintrc.json`, updates to `.docs/RULES.md` and ADR 0004, and verification of every acceptance criterion.
- **Out (non-goals):** CI, release tooling, commit prompts, changes to `pre-commit` or `pre-push`, scope restrictions, rewriting history, and changes to `apps/*` or `packages/*`.

## Decisions & Assumptions

- **Product decisions** are locked in the spec and are not reopened here.
- **Edit ADR 0004 instead of adding ADR 0005** — it is uncommitted and covers the same decision; the result is one accurate record.
- **No permanent automated test for the hook** — the spec calls for verification in a temporary clone, and a permanent test would mostly test commitlint itself; a later config mistake would only surface when someone commits.
- **Copy the working files into the temporary clone** — the setup is uncommitted, so a plain clone would only contain the starter template. The clone lives outside the repository and is deleted afterwards.
- **Assumption:** the test commits in the clone run the real `pre-commit` hook too, as they would for a contributor.

## Architecture Impact

- **Domain slice(s):** none; this is repository tooling.
- **Layers touched:** none of application / domain / infrastructure / interface.
- **Shared module changes:** none.
- **Data model / API / UI contracts:** none. The commit message format is the only contract.

## Implementation Slices

1. **Allow long body and footer lines**
   - Changes: `.commitlintrc.json` sets `body-max-line-length` and `footer-max-line-length` to `[0]` (disabled).
   - Acceptance criteria: messages with a body line or a `BREAKING CHANGE:` line over 100 characters are accepted; a header over 100 characters is still rejected.
   - Tests: run the three messages through the installed hook before the change (body and footer rejected) and after it (both accepted).

2. **Align the documentation**
   - Changes: `.docs/RULES.md` gains the scope policy and length rules; ADR 0004 records the two disabled rules and all the ways the local check can be bypassed. Check that `.docs/AGENTS.md`, `.docs/ARCHITECTURE.md`, and `README.md` are still accurate.
   - Acceptance criteria: the documents match the config and the spec.
   - Tests: review against `.commitlintrc.json`.

3. **Verify on a fresh clone**
   - Changes: none in the repository, except ticking the acceptance criteria in the spec that pass.
   - Acceptance criteria: after `bun install`, the hook exists and `bunx lefthook validate` exits 0; six valid messages create commits and three invalid ones do not.
   - Tests: real `git commit` runs in the temporary clone, checking the exit code, the output, and the commit count.

## Validation

- **Automated checks from `.docs/QA.md`:** `bun run lint`, `bunx oxfmt --check`, `bun run types:check`, `bun run test`, `bun run test:e2e`, `bun run build`.
- **Manual QA steps:** in a temporary clone, commit with `added some stuff` (rejected), then with `chore: verify commit hook` (accepted).

## Risks & Open Questions

- **The check can be bypassed** with `--no-verify`, from a clone without hooks, or on GitHub's website — accepted in the spec; a future CI spec should cover it.
- **Commit delay** — about 4 seconds per commit was measured with three checks running in parallel; the time for a single commit will be measured in slice 3 and reported.
- **Open questions:** none.
