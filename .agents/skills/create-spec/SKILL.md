---
name: create-spec
description: Turn a prompt, rough idea, or user request into a refined spec saved in .specs/ using .specs/_template.md. Use when starting a new feature, task, or foundation and no spec exists yet. Do not write code or implementation plans.
---

# Create Spec

Turn a prompt into a refined spec in `.specs/` that a coding agent can plan and implement without guessing. Create a grounded draft, then refine it with the `refine-spec` skill before treating it as ready.

## Draft-only mode

Use this mode only when the `breakdown-specs` skill asks for it explicitly. Never infer it from the prompt or the size of the work.

- Use the number, name, outcome, dependencies, shared decisions, and original prompt that were passed in.
- Follow steps 1 and 2, but ask the user nothing. List each undecided point as an open question with an owner.
- Quote the original prompt in `Source:`, list the dependencies in Context as `**Depends on:**` (or `None`), and record the shared decisions under Decisions.
- Skip steps 3 and 4, leave `Status: Draft`, and return to `breakdown-specs`. `implement-me` refines the spec before it is planned.

## 1. Load context first

- Read `.docs/AGENTS.md` and the relevant documents in `.docs/` (`BUSINESS.md`, `ARCHITECTURE.md`, `DEVELOPMENT.md`, `DESIGN.md`/`DESIGN_SYSTEM.md` for UI, `QA.md`, `RULES.md`).
- Read `.specs/_template.md` and scan existing `.specs/*` and `.adrs/*` for related specs, conventions, and recorded decisions. Avoid duplicating or contradicting existing specs.
- Inspect the current codebase as needed so the draft reflects actual apps, packages, scripts, and constraints.

## 2. Draft the spec

- Derive a lowercase kebab-case name from the request and create `.specs/[number]-[name].md` from `.specs/_template.md` with `Status: Draft` and `Source:` pointing to the prompt or conversation.
- Fill every section with concrete content grounded in `.docs/` and the codebase: Scope (In / Out / affected areas), Context, Business necessity, Acceptance Criteria, What to do, What not to do, Result, and Decisions & Open Questions.
- Where the prompt is ambiguous, write the best-supported recommendation as a decision with its rationale and list the uncertainty under Decisions & Open Questions. Do not invent requirements or silently pick consequential trade-offs.
- If you need to ask the user anything while drafting, use the grill-me style: **one question at a time**, challenging vague or contradictory answers and demanding a concrete resolution before moving on.
- Leave no `TODO` placeholders.

## 3. Refine the spec

Invoke the `refine-spec` skill on `.specs/[number]-[name].md` and follow it end to end: compact audit, grill-me-style interview (**one question at a time**, pressure-testing each answer until the largest remaining ambiguity is settled), lock decisions with explicit confirmation, and rewrite the file against `.specs/_template.md`. Never batch interview questions or dump a questionnaire. Do not duplicate its interview or quality rules here.

## 4. Report

Report concisely:

1. Spec file path and status.
2. Locked decisions and rationale.
3. Remaining open questions and risks.
4. Suggested next step: `feature-concept` to produce `./.plans/[spec-file-name]-plan.md`, or `implement-me` for the end-to-end flow.

Wait for confirmation before proceeding when invoked as part of a larger workflow.
