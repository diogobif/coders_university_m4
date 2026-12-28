# Commit and Push Command

Status: Implemented
Source: User request on 2026-12-27: "create a new command `commit-and-push` that will do a git status and check all the pending files and create a commit message, do git add and push. We must follow conventional-commits, inform claude as co-author. At the end of the execution of each spec we should run the `commit-and-push` to do the commit and push." Refined through an interview on the same day.

## Scope

- **In:**
  - A project skill `commit-and-push`, callable as `/commit-and-push`, that reviews all pending changes, proposes a branch and one or more Conventional Commits messages with Claude as co-author, asks for approval once, then stages, commits, and pushes.
  - Running that skill as the last step of `implement-me`, after validation passes and the delivery report is shown.
  - Documenting the step in the project rules and agent guide.
- **Out:**
  - Creating pull requests, merging, tagging, or releasing.
  - CI/CD.
  - Creating the remote repository or setting up its credentials.
  - Rewriting history, amending commits, or force-pushing.
  - Splitting changes inside a single file across commits.
- **Affected areas:** `.agents/skills/commit-and-push/` (new), `.agents/skills/implement-me/SKILL.md`, `.gitignore`, `.docs/AGENTS.md`, `.docs/RULES.md`, `.adrs/` (new ADR for the branch and push policy; update to ADR 0002), the `lint-staged` section of the root `package.json`, and the local link in `.claude/skills/`. No changes to `apps/*` or `packages/*`.

## Context

- **Skills:** project-authored skills live in `.agents/skills/<name>/` with a `SKILL.md` and `agents/openai.yaml`, and are linked into `.claude/skills/`, which is not committed. `.gitignore` ignores third-party skills and needs a `!/.agents/skills/<name>/` line for each project-authored one.
- **Hooks:** `pre-commit` runs lint-staged, which can modify staged files; `commit-msg` runs commitlint (`.specs/001-conventional-commits.md`, `.adrs/0004-conventional-commits.md`); `pre-push` runs `types:check` and `test`. In a test clone, each commit took about 4 seconds.
- **Git state:** the only branch is `main`, with one commit (`b87f321`). No remote is configured, so a push cannot succeed yet. The `gh` CLI was not found on the shell's PATH.
- **Pending work:** everything since the starter template is uncommitted, including the foundation, the workflow skills, and spec 001. `apps/app/test-results/.last-run.json` is generated output that is not ignored.
- **Current rule:** `implement-me` ends with a delivery report and does not commit.
- **Assumption:** the user provides the URL of an empty remote repository before the first real push. Building and testing the command does not depend on it.

## Business necessity

The platform will be built spec by spec (`.docs/RULES.md`). Finished work currently stays only in the working folder, where it can be lost and mixes with the next change. Committing and pushing at the end of each spec gives every feature a traceable history, backed up on the remote, on a branch the user can review before merging.

## Acceptance Criteria

Review and approval:

- [x] The agent inspects `git status` and the content of the pending changes, including untracked files, before proposing anything.
- [x] The proposal shows the branch, the files in each commit, each full commit message, any files held back with the reason, and whether a push is possible.
- [x] Nothing is staged, committed, or pushed, and no branch is created, before the user approves. One approval covers all of it.
- [x] If the user rejects the proposal, the working folder and branches are unchanged.

Branches:

- [x] On `main`, a new branch `<type>/<spec-name>` is created (e.g., `feat/002-commit-and-push`), or `<type>/<short-description>` for work without a spec. `main` gains no commits.
- [x] On a non-`main` branch that matches the current work, that branch is used.
- [x] On a branch that belongs to a different spec, the command stops and asks whether to create the new branch from the current one or commit to the current branch.

Commits:

- [x] Every message passes commitlint and ends with a plain-text line naming the Claude model that did the work, with no `Co-Authored-By:` trailer or email address.
- [x] A finished spec produces one commit containing its code, tests, docs, spec, plan, and ADR. Clearly unrelated changes are proposed as separate commits.
- [x] Files that appear to contain secrets and generated files are not committed, and are listed for the user.

Push and failures:

- [x] After approval, the branch is pushed to the remote with upstream tracking set.
- [x] With no remote, the proposal says so and offers a local commit only. The final report states that nothing was pushed.
- [x] With no pending changes and no unpushed commits, the command reports that and changes nothing.
- [x] With no pending changes but unpushed commits on a non-`main` branch, the command offers to push them.
- [x] If a hook or the push fails, the command stops and reports the error. Commits already made stay local, and `--no-verify`, amending, and force-pushing are never used.

Integration:

- [x] `implement-me` shows its delivery report, then runs `commit-and-push`, and only when its validation checks passed.
- [x] The skill is tracked by git and available as `/commit-and-push` in Claude Code.
- [x] `.docs/RULES.md` and `.docs/AGENTS.md` describe the step.
- [x] A commit that contains only format-ignored files, such as `.specs/`, passes the `pre-commit` hook.

## What to do

1. Create `.agents/skills/commit-and-push/` with `SKILL.md` and `agents/openai.yaml`, following the existing skill structure.
2. Add its exception to `.gitignore` and its link in `.claude/skills/`.
3. Add `commit-and-push` to `implement-me` as the final step, after the delivery report.
4. Update `.docs/RULES.md` and `.docs/AGENTS.md`, and record the branch and push policy in a new ADR.
5. Verify the behavior in a temporary clone that pushes to a local bare repository, so nothing reaches a real remote during testing.

## What not to do

- Do not commit or push to `main`.
- Do not bypass hooks, force-push, amend, or rewrite commits.
- Do not create pull requests, merge branches, create a remote repository, or change git credentials.
- Do not run `commit-and-push` from `implement-me` when validation has failed.
- Do not change the existing hooks, except for the approved `oxfmt` option in the `lint-staged` configuration (see Decisions).

## Result

Finishing a spec ends with one approval, after which its changes are committed on their own branch with a conventional message, co-authored by Claude, and pushed. The user reviews and merges the branch. The same command can be run at any time for other pending work. To verify manually, change a file on `main`, run `/commit-and-push`, approve, and check that a new branch holds the commit while `main` is unchanged.

## Decisions & Open Questions

- **Decision:** Implement the command as a project skill. — *Rationale:* matches the existing workflow commands, and `implement-me` can call it. ; *Impact:* available as `/commit-and-push` and tracked by git.
- **Decision:** One branch per spec; never push to `main`. — *Rationale:* each feature can be reviewed or dropped before it reaches `main`. ; *Impact:* the user merges every spec.
- **Decision:** Stop and ask when the branch belongs to a different spec. — *Rationale:* prevents silently mixing specs. ; *Impact:* one extra question when the previous spec is not merged.
- **Decision:** Name branches `<type>/<spec-name>`, or `<type>/<short-description>` without a spec. — *Rationale:* uses the same types as commit messages. ; *Impact:* branches can be matched to specs by name.
- **Decision:** Ask for approval once, before any change. — *Rationale:* a push cannot be cleanly undone. ; *Impact:* nothing is fully automatic; one reply per run.
- **Decision:** Split only clearly unrelated changes, by whole file. — *Rationale:* a commit should describe and undo one piece of work. ; *Impact:* a file with mixed changes goes into the commit it fits best.
- **Decision (revised by the user after the first merge):** Credit the Claude model in a plain-text line instead of a `Co-Authored-By:` trailer. — *Rationale:* GitHub shows the trailer as a second author, and the user must be the only one. ; *Impact:* e.g., `Co-authored with Claude Opus 5.6`. Commits made before this change still have the trailer.
- **Decision:** Hold back suspected secrets and generated files. — *Rationale:* a pushed secret must be treated as leaked. ; *Impact:* the user is told which files were left out.
- **Decision:** Offer a local commit only when there is no remote. — *Rationale:* the work is still saved in git. ; *Impact:* the command never reports a push that did not happen.
- **Decision:** Rely on the existing hooks for checks. — *Rationale:* `implement-me` has already run the full checks, and the hooks cover lint, format, types, and tests. ; *Impact:* a standalone run does not include E2E tests or the build.
- **Decision:** Run `oxfmt` with `--no-error-on-unmatched-pattern` in `lint-staged` (approved by the user during implementation). — *Rationale:* `oxfmt` failed when every staged file was format-ignored, which blocked commits of specs, plans, docs, ADRs, or skills alone. ; *Impact:* such commits pass; all other files are still formatted.
- **Open question:** What is the URL of the remote repository? — *Owner:* user; needed before the first real push, not for building or testing.
