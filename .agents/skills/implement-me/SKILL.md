---
name: implement-me
description: Execute a named spec from start to finish. Pass the spec name (for example, `/implement-me agent-onboarding` or "implement the connectors spec"). Reads .docs/AGENTS.md first, invokes feature-concept to clarify requirements and generate ./.plans/[spec-file-name]-plan.md, then implements the spec in vertical slices, validates it, and delivers the required report. Use whenever asked to implement, build, or execute a spec or feature in this repository.
---

# Implement Me

Take a spec name to working, verified code through one controlled flow: context -> clarification & plan -> implementation -> validation -> report -> commit and push. Do not skip the clarification step; guessing requirements is the main source of rework.

## Orchestrated mode

Use this mode only when the `orchestrate-me` skill asks for it explicitly. The user has already approved the spec, the plan, and local commits, and cannot be asked anything. Follow all the steps below, with these changes:

- **Steps 2 and 3:** do not refine or interview. Read the approved spec and plan. If either is missing, unapproved, or no longer fits the code, end with `BLOCKED`.
- **Step 5:** end with `BLOCKED` instead of flagging a deviation to the user. Report each finished slice.
- **Step 6:** while implementing, run only lint, type checks, and unit tests. When the work is complete, end with `READY`. After you receive the check turn, run all the checks. Fix failures within the approved plan. If the same check still fails after three attempts, end with `FAILED` and do not commit.
- **Step 8:** keep the check turn and follow the "Orchestrated mode" of `commit-and-push`. Then end with `DONE` and the delivery report.

## 1. Read agent context (first action)

Read `.docs/AGENTS.md` completely and follow it. Then read the referenced `.docs/` files needed for the task (`BUSINESS.md`, `ARCHITECTURE.md`, `DEVELOPMENT.md`, `DESIGN.md`, `DESIGN_SYSTEM.md`, `QA.md`, `RULES.md`).

## 2. Resolve the spec

- The spec name is the argument after the skill invocation. If it is missing or ambiguous, list candidate specs and ask the user to pick one.
- Search `./.specs/`, `./docs/specs/`, `.docs/`, and `./.plans/`, plus paths matching the provided name. Read the full spec before asking questions.
- If no spec file exists, treat the user's description as the spec source and say so explicitly.
- If the status is `Draft`, invoke the `refine-spec` skill on it and get the user's approval before continuing. `Refined` and `Approved` specs go straight to step 3. If it is `Implemented`, ask the user what should change before continuing.

## 3. Clarify and generate the plan

Invoke the `feature-concept` skill and follow it end to end. Use it to ask deep questions, lock decisions, and write `./.plans/[spec-file-name]-plan.md`.

Get explicit user confirmation of the decisions and plan before changing code. If an approved plan already exists for this spec, verify that it still matches the current codebase; only re-run the interview when the spec or context changed.

## 4. Load domain skills before coding

Load the relevant skills based on what the plan touches:

- **Any UI change:** `frontend-design` and `web-design-guidelines`; use `shadcn` for components and the design system.
- **Next.js / React:** `nextjs-best-practices` and `vercel-react-best-practices`.
- **Postgres / Supabase:** `supabase-postgres-best-practices`.
- **Tests:** `tdd` (red -> green, one vertical slice at a time, test at agreed seams).
- **Browser flows / E2E:** `playwright`.

## 5. Implement in vertical slices

Follow `.docs/DEVELOPMENT.md` and `./.plans/[spec-file-name]-plan.md`:

- Slice by domain, keep application / domain / infrastructure / interface boundaries clear, and place shared logic in the shared module.
- Work one slice at a time: write the failing test, implement the minimum to pass, then move to the next slice.
- Keep changes scoped to the approved plan. Flag any needed deviation to the user before continuing.
- Create an ADR in `.adrs/*.md` for meaningful architectural decisions as they are made.

## 6. Validate

Run the checks listed in `.docs/QA.md` for the impacted scope, then the full relevant set before finishing. Validate UI accessibility and responsiveness manually for UI changes.

Never claim a check passed unless you ran it. If a command or test suite does not exist yet, state the gap explicitly in the report.

When every check passes, set the spec to `Status: Implemented` and tick the acceptance criteria you verified.

## 7. Delivery report (per `.docs/RULES.md`)

Report:

1. **Architectural decisions** + ADR summary (include ADR file paths).
2. **Manual QA steps** for the user to verify the change.
3. **Files modified** (and created).
4. **Libraries installed** (or "none").
5. **Rationale** for key decisions, implementation choices, and deviations.
6. **Validation results** — exact commands run and their outcomes, plus any unrun checks.

## 8. Commit and push

After the delivery report, invoke the `commit-and-push` skill to propose the commit and push for this spec. It asks the user for approval before changing anything.

Skip this step when any validation check failed or was not run, and say why. Never commit unvalidated work.
