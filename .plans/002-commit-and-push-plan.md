# Commit and Push Command — Implementation Plan

Source spec: `.specs/002-commit-and-push.md`
Status: Approved

## Objective

Add a `/commit-and-push` project skill that turns pending changes into reviewed, conventional, co-authored commits on a branch and pushes them after one approval, and make it the last step of `implement-me`.

## Success Criteria

- Every acceptance criterion in the spec is exercised in a temporary clone with a local bare repository as its remote.
- `main` gains no commits in any scenario, and nothing changes before approval.
- `implement-me`, `.docs/RULES.md`, and `.docs/AGENTS.md` describe the same final step.

## Scope

- **In:** the new skill, its `.gitignore` exception and local link, the `implement-me` step, docs, and ADR 0005.
- **Out (non-goals):** pull requests, merging, CI, remote creation, credentials, hook changes other than the approved `oxfmt` option, helper scripts, and changes to `apps/*` or `packages/*`.

## Decisions & Assumptions

- **Product decisions** are locked in the spec and are not reopened here.
- **Instructions only, no helper script** — reviewing changes, grouping them, and writing messages need judgment, and the git commands are short; there is no script to maintain, but the behavior depends on the agent following the skill.
- **Definition of files to hold back** — secrets: `.env*` files except examples, private keys and certificates, credential files, and any file whose content contains a token, password, or key that looks real. Known local development defaults, such as Grafana's `admin` password in `docker-compose.yml`, are allowed but mentioned. Generated: build output, caches, logs, and test results.
- **Matching a branch to a spec** — by the spec number and name in the branch, such as `feat/002-commit-and-push`.
- **Deviation, approved during implementation:** `lint-staged` runs `oxfmt --no-error-on-unmatched-pattern`, because the `pre-commit` hook rejected commits containing only format-ignored files, including this spec's own. Recorded in ADR 0002.
- **ADR 0005** records the branch and push policy.
- **Assumption: `main` must reach the remote once, by hand.** The command never pushes `main`, so with an empty remote the first feature branch would have no `main` to merge into, and GitHub would make that branch the default. The user runs `git push -u origin main` once after adding the remote. The command detects a remote without `main` and says so in its proposal.

## Architecture Impact

- **Domain slice(s):** none; this is workflow tooling.
- **Layers touched:** none of application / domain / infrastructure / interface.
- **Shared module changes:** none.
- **Data model / API / UI contracts:** none. The skill's contract is its proposal, single approval, and final report.

## Implementation Slices

1. **The `commit-and-push` skill**
   - Changes: `.agents/skills/commit-and-push/SKILL.md` and `agents/openai.yaml`, the `.gitignore` exception, and the `.claude/skills/` link.
   - Acceptance criteria: review and approval, branches, commits, and push and failure criteria from the spec; the skill is tracked and listed in Claude Code.
   - Tests: the scenarios in slice 3.

2. **Integration and documentation**
   - Changes: a final step in `implement-me`; `.docs/RULES.md`, `.docs/AGENTS.md`, and ADR 0005.
   - Acceptance criteria: the step runs after the delivery report and only when validation passed.
   - Tests: review the documents against each other and the spec.

3. **Scenario verification in a temporary clone**
   - Changes: none in the repository, except ticking the spec criteria that pass and fixing problems found in the skill.
   - Scenarios: new branch from `main`; matching branch; another spec's branch; two unrelated changes; a planted fake secret and a generated file; no remote; nothing pending; unpushed commits only; a rejected commit; a failed push; a rejected proposal.
   - Tests: the agent follows the written skill in each scenario and checks branches, commit counts, messages, and the contents of the bare remote. Approvals are simulated.

## Validation

- **Automated checks from `.docs/QA.md`:** `bun run lint`, `bunx oxfmt --check`, `bun run types:check`, `bun run test`, `bun run test:e2e`, `bun run build`.
- **Manual QA steps:** the first real run, on the repository's own pending work: check the proposal, approve it, and confirm that `main` is unchanged.

## Risks & Open Questions

- **The agent testing the skill also wrote it** — it may fill gaps in the instructions from memory. The first real run is the independent check.
- **Secret detection is a judgment, not a scanner** — the file list in the proposal lets the user catch a miss.
- **`lint-staged` runs on each commit** — splitting commits while other changes are unstaged is covered by the two-commit scenario.
- **Open question:** remote repository URL — owner: user; needed before the first real push.
