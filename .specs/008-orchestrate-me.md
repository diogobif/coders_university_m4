# Orchestrate Me Skill

Status: Approved
Source: User request on 2026-12-28: "we need to create a new skill similar to implement-me, the difference will be that we will give a range of specs numbers to be implemented at once. The idea is that you will orchestrate subagents, for each spec you will create one subagent that will be responsible to execute the whole spec. In this way we are able to develop n spec in paralel at same time. The spec range will be informed like this: 001-010. In this case the specs from 001 to 010 should be implemented, and 10 subagents to be orchestrated and managed by the orchestrator. The whole subagent development must be made in paralel on background. Always informing the progress to the orchestrator. The new skill should be callled `orchestrate-me`" Refined through an interview on the same day.

## Scope

- **In:**
  - A project skill `orchestrate-me`, callable as `/orchestrate-me <first>-<last>` (for example `/orchestrate-me 005-007`). The session that runs it is the orchestrator. It starts one background subagent per spec, and each subagent executes its whole spec.
  - Progress reports from every subagent to the orchestrator, and from the orchestrator to the user.
  - A way for `implement-me` to run inside a subagent, which cannot interview the user.
  - Whatever is needed for several specs to be built and tested on one machine at the same time.
  - Documenting the skill in the agent guide and project rules.
- **Out:**
  - Splitting prompts into specs (`breakdown-specs`).
  - Merging branches, opening pull requests, or pushing `main`.
  - Running subagents in the cloud or on other machines.
- **Affected areas:** `.agents/skills/orchestrate-me/` (new), `.agents/skills/implement-me/SKILL.md`, `.gitignore`, `.docs/AGENTS.md`, `.docs/RULES.md`, `.agents/skills/commit-and-push/SKILL.md`, `.specs/` (template and the status of finished specs), `.adrs/`, and the local link in `.claude/skills/`.

## Context

- **Depends on:** None. It builds on `implement-me`, `refine-spec`, `feature-concept`, and `commit-and-push`.
- **Interviews:** `implement-me` refines Draft specs, confirms the plan, and approves the commit with the user. A background subagent cannot ask the user directly, so these points must be handled by the orchestrator.
- **Working copies:** agents that share one folder would overwrite each other's files and branches. Each needs its own git worktree. A new worktree has no `node_modules`, no `apps/api/.env`, and no `.claude/skills/`. Third-party skills in `.agents/skills/` are ignored by git, so they are missing too.
- **Dependencies between specs:** each spec lists them in its Context as `**Depends on:**`. The specs waiting today form a chain: `005-confirm-account` needs `004-sign-up`, `006-sign-in` needs `005`, and `007-reset-password` needs `006`.
- **Finished specs:** before this spec, finished specs stayed `Approved`, the same as specs that were ready but not built.
- **Shared ports:** `apps/app/playwright.config.ts` always uses ports 4174 and 5174 and refuses to reuse a running server, so two browser test runs at the same time fail.
- **Shared files:** specs that change the database each add an entry to `supabase/migrations/meta/_journal.json`, and those branches conflict when merged. The same can happen in `schema.ts`, `bun.lock`, and `.docs/`. ADR numbers can also collide.
- **Branch policy:** one branch per spec, pushed after one approval, merged by the user (`.adrs/0005-branch-and-push-policy.md`).

## Business necessity

Specs are implemented one at a time, and the user has to stay with each one. Running independent specs together shortens the time to deliver a product area (`.docs/BUSINESS.md`) and gathers the user's decisions into fewer moments.

## Acceptance Criteria

Range:

- [ ] `/orchestrate-me 005-007` selects every spec from 005 to 007, both included. One number, such as `005`, selects one spec.
- [ ] An invalid or reversed range starts nothing and shows the expected format.
- [ ] Before anything starts, the user sees the selected specs, their dependencies, the numbers with no spec file, and the specs left out because they are already implemented.

Execution:

- [ ] Each selected spec has exactly one subagent, running in the background in its own worktree and on its own branch, `<type>/<spec-name>`.
- [ ] Specs that do not depend on each other are developed at the same time, with no limit on their number. A spec that depends on another starts when that one is validated, and contains its work.
- [ ] Two specs that both change the database run one after the other.
- [ ] No subagent waits for an answer from the user. Specs are refined and plans approved before their subagent starts, and a later question goes through the orchestrator.
- [ ] Each subagent follows `implement-me` from implementation to the delivery report, including the checks in `.docs/QA.md`.
- [ ] Only one subagent at a time runs the build and browser tests and commits.

Progress:

- [ ] Each subagent reports to the orchestrator when it starts, after each implementation slice, when it is blocked, and when it finishes or fails.
- [ ] The orchestrator shows the user one table with every spec's state after each change of state.
- [ ] When one subagent fails, unrelated subagents continue, and the specs that depend on the failed one do not start.

Delivery:

- [ ] Launching the range approves local commits. Nothing is pushed before one approval at the end, and a spec with failed or missing checks is never committed.
- [ ] The final report lists, per spec, the result, branch, checks, and open points, and gives the order in which to merge.
- [ ] The skill is tracked by git, available as `/orchestrate-me` in Claude Code, and described in `.docs/AGENTS.md` and `.docs/RULES.md`.
- [ ] The checks in `.docs/QA.md` pass.

## What to do

1. Add an orchestrated mode to `implement-me` and `commit-and-push` for running inside a subagent.
2. Add the `Implemented` status to the template and to `implement-me`, and set it on specs `000` to `004`.
3. Create the `orchestrate-me` skill: read the range, order the specs, create the worktrees, settle all decisions, start the subagents, follow progress, and deliver.
4. Add its exception and the worktree folder to `.gitignore`, and its link in `.claude/skills/`.
5. Record the parallel execution model in an ADR, and update `.docs/AGENTS.md` and `.docs/RULES.md`.
6. Verify the git steps in a temporary copy: worktrees, checks, commits, merged dependencies, and cleanup. Verify the subagents on the first real range.

## What not to do

- Do not copy the rules of `implement-me`, `refine-spec`, `feature-concept`, or `commit-and-push` into the new skill; refer to them.
- Do not change how `implement-me` behaves when the user runs it directly.
- Do not let subagents push, merge, or answer product questions by guessing.
- Do not delete a worktree that has uncommitted work.

## Result

The user gives a range, answers the open decisions once, and gets one validated branch per spec while following progress in one place. To verify manually, run the skill on two small independent specs and check that both progress at the same time in separate worktrees.

## Decisions & Open Questions

- **Decision:** Name the skill `orchestrate-me` and take the range as `NNN-NNN`. — *Rationale:* requested by the user. ; *Impact:* none on existing skills.
- **Decision:** One subagent per spec, running in the background and reporting to the orchestrator. — *Rationale:* requested by the user. ; *Impact:* the orchestrator does not implement specs itself.
- **Decision:** One git worktree per spec. — *Rationale:* agents sharing a folder would overwrite each other. ; *Impact:* each worktree needs its own setup and disk space.
- **Decision:** A dependent spec waits for the ones it needs and branches from their work. — *Rationale:* it can be built and tested against real code. ; *Impact:* a chain such as 005-007 runs one after another.
- **Decision:** Refine all specs and approve all plans before launch. — *Rationale:* subagents cannot interview the user. ; *Impact:* a longer start, and plans of dependent specs are rechecked before they start.
- **Decision:** Launching approves local commits; all pushes are approved once at the end. — *Rationale:* dependent specs do not wait for the user, and nothing leaves the machine unapproved. ; *Impact:* an exception to ADR 0005, recorded in ADR 0009.
- **Decision:** Add the status `Implemented`. — *Rationale:* a range can skip finished specs reliably. ; *Impact:* the template and `implement-me` change.
- **Decision:** No limit on subagents, but only one at a time runs the full checks and commits. — *Rationale:* the test ports are fixed, and an overloaded machine causes false failures. ; *Impact:* subagents may queue at the end.
- **Decision:** Specs that both change the database run in order. — *Rationale:* their migration files would conflict. ; *Impact:* less parallel work for those specs.
- **Decision:** Start from the branch checked out at launch. — *Rationale:* finished specs may not be merged into `main` yet. ; *Impact:* the launch branch must contain every finished dependency.
- **Decision:** A failed or blocked subagent does not stop unrelated ones, and never guesses. — *Rationale:* one problem should not waste the other work. ; *Impact:* the user may be asked questions during the run.
- **Decision:** Build this skill without a separate plan. — *Rationale:* requested by the user for skills. ; *Impact:* this spec is the only planning document.
- **Open questions:** None.
