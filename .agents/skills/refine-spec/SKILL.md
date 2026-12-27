---
name: refine-spec
description: Refine an existing spec in .specs/ (or pasted spec text) into a clear, unambiguous, template-compliant spec through a focused interview. Use when a spec is vague, incomplete, outdated, or before handing it to feature-concept or implement-me. Do not write code or implementation plans.
---

# Refine Spec

Turn a rough or stale spec into an unambiguous specification that a coding agent can plan and implement without guessing. Refine the spec itself — do not write code, create plans in `./.plans/`, or start implementation.

## 1. Load context first

- Read `.docs/AGENTS.md` and the relevant documents in `.docs/` (`BUSINESS.md`, `ARCHITECTURE.md`, `DEVELOPMENT.md`, `DESIGN.md`/`DESIGN_SYSTEM.md` for UI, `QA.md`, `RULES.md`).
- Read `.specs/_template.md` and the target spec in `.specs/` (or the spec text provided by the user).
- Check other files in `.specs/` and `.adrs/` for related specs, conventions, and recorded decisions.
- Inspect the current codebase when needed to ground claims about existing apps, packages, commands, and constraints. Never invent facts about the repository.

## 2. Audit the spec

Check every section of `.specs/_template.md` and flag:

- **Placeholders or vagueness:** `TODO`, "etc.", "properly", "fast", "as needed", undefined terms.
- **Scope:** clear In / Out / affected areas, with no hidden scope creep.
- **Context and business necessity:** grounded in `.docs/BUSINESS.md` and the actual current state, with explicit assumptions.
- **Acceptance criteria:** observable, verifiable, covering happy paths and key failure/empty states, with concrete validation commands or manual checks.
- **What to do / What not to do:** concrete work items aligned with `.docs/ARCHITECTURE.md` and `.docs/DEVELOPMENT.md`, plus explicit non-goals.
- **Result:** a testable end state.
- **Decisions & Open Questions:** unresolved decisions surfaced instead of silently assumed; no conflicts with recorded decisions or docs.

Present a compact audit (what is solid, what is missing or contradictory) before asking the first question. End the audit turn with a single opening question rather than a list of questions.

## 3. Run the interview (grill-me style)

- Ask **one question at a time**. Never batch questions, number a questionnaire, or present multiple decision points in one turn. Wait for the answer, then pick the next question based on what the user actually said.
- Start with the largest remaining ambiguity: outcome, scope boundaries, users/flows, data and contracts, interfaces, integrations, non-functional constraints, test seams, and validation. Drill into each until it is settled before moving to the next.
- For each question, state the ambiguity and its concrete impact on implementation, offer a concrete recommended default when the codebase already implies one, name the trade-off, and demand an explicit confirmation or override.
- Pressure-test every answer. Challenge vague, hedged, or contradictory responses directly ("as needed", "properly", "whatever you think", "sure", an answer that contradicts `.docs/` or the repo): restate what is still undefined, explain why a coder would have to guess, and re-ask in a sharper form. Do not move on to a new topic to escape an unresolved answer.
- When the user says "whatever you think," propose the specific decision with rationale and get explicit sign-off. Never treat silence or a terse "confirm" on unstated sub-choices as agreement on consequential choices — surface those sub-choices explicitly first.
- Surface conflicts with `.docs/` or existing specs/ADRs explicitly rather than silently overriding them.
- Keep going until every blocking ambiguity is resolved; defer only non-blocking implementation-time details into explicit open questions with an owner.

## 4. Lock the decisions

Before rewriting the spec, summarize the decisions as `decision -> rationale -> impact` and ask the user to confirm or correct them. Do not write the refined spec while a blocking decision is unresolved.

## 5. Write the refined spec

- Save in place at the original `.specs/[name].md` path. If only spec text was provided and no file exists, choose a lowercase kebab-case name and create `.specs/[name].md`.
- Follow `.specs/_template.md` exactly: keep all sections, replace guidance with concrete content, and leave no `TODO` placeholders. Use "N/A" with a reason for sections that genuinely do not apply.
- Set `Status: Refined` after the interview; set `Status: Approved` only when the user explicitly signs off on the refined spec.
- Keep the diff scoped to the spec file. Do not create plans, ADRs, or code as part of this skill.

## 6. Report

Report concisely:

1. Spec file path and status.
2. Key refinements made (and any conflicts resolved or escalated).
3. Locked decisions and remaining open questions.
4. Suggested next step: `feature-concept` to produce `./.plans/[spec-file-name]-plan.md`, or `implement-me` for the end-to-end flow.

Wait for confirmation before proceeding when invoked as part of a larger workflow.
