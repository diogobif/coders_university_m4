# Project Rules

These rules define the expected workflow for any development task in this repository.

## 1. Plan Before Coding

- Start from a refined spec in `.specs/` following `.specs/_template.md` (use `create-spec` for a new one or `refine-spec` for an existing one).
- When a request covers several features, split it first with `breakdown-specs`. It creates Draft specs that are implemented one at a time, and each is refined before it is planned.
- Before starting implementation, create a plan and save it to `./.plans/[spec-file-name]-plan.md`.
- Build the plan using the `feature-concept` skill to ask the necessary questions and reach a clear, complete understanding of the work.
- The plan should capture scope, assumptions, affected areas, and validation steps.
- To execute a named spec end to end (context, plan, implementation, validation, report, commit and push), use the `implement-me` skill.
- To execute several specs at once, use the `orchestrate-me` skill with a range such as `005-010`.
- A spec's status is `Draft`, `Refined`, `Approved`, or `Implemented`. `implement-me` sets `Implemented` after every check passes.

## 2. Required Context

- Read the relevant documents in `.docs/` before making changes.
- Follow `AGENTS.md`, `ARCHITECTURE.md`, `DEVELOPMENT.md`, `DESIGN.md`/`DESIGN_SYSTEM.md` (for UI), and `QA.md` as applicable.

## 3. End-of-Task Delivery Report

At the end of each task/iteration, report:

1. **Architectural decisions** (include a brief ADR summary).
2. **Manual QA steps** to verify the change.
3. **Files modified**.
4. **Libraries installed** (if any).
5. **Rationale** for the key decisions and implementation choices.

## 4. ADRs

- Create an ADR file for meaningful architectural decisions at `.adrs/*.md`.
- Use a clear, descriptive filename (e.g., `0001-use-supabase-for-auth.md`).
- Keep ADRs concise: context, decision, consequences.

## 5. Quality Bar

- Do not finish with unverified claims. Run the checks in `QA.md` when applicable.
- Keep changes scoped, testable, and aligned with the project's architecture and design guidelines.

## 6. Commit Messages

- Use Conventional Commits: `type(optional-scope): description` (e.g., `feat(agents): add agent creation`).
- Allowed types: `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style`, `test`.
- Scopes are optional and can have any name.
- Keep the header (first line) to 100 characters. Body and footer lines have no length limit.
- Commitlint enforces this through the `commit-msg` hook; do not bypass it with `--no-verify`.

## 7. Commit and Push

- At the end of every spec, after validation passes and the delivery report is shown, run the `commit-and-push` skill.
- Use one branch per spec, named `<type>/<spec-name>` (e.g., `feat/002-commit-and-push`). Do not commit to or push `main`; the user merges.
- Get one approval of the branch, files, and messages before committing or pushing. With `orchestrate-me`, launching the range approves local commits of validated work, and all pushes are approved once at the end.
- End every commit message with a plain-text line naming the Claude model that did the work (e.g., `Co-authored with Claude Opus 5.6`). Never use a `Co-Authored-By:` trailer or an email address: the user must be the only commit author.
- Never force-push, amend, or commit suspected secrets.
