---
name: feature-concept
description: Deep, assertive interview that turns a rough feature idea or spec into an unambiguous, executable plan. Use whenever planning a feature, refining requirements, before writing a plan in ./.plans/, or when another skill (such as implement-me) needs to convert a spec into actions. Ask probing questions, pressure-test vague answers, resolve trade-offs, and produce ./.plans/[spec-file-name]-plan.md.
---

# Feature Concept

The goal is to remove ambiguity before code is written. Vague requirements produce speculative code, missed edge cases, and rework. Run a focused interview, lock explicit decisions, and turn them into a plan that a coding agent can execute without guessing.

## 1. Load context first

Read `.docs/AGENTS.md`, then the relevant documents in `.docs/` (`BUSINESS.md`, `ARCHITECTURE.md`, `DEVELOPMENT.md`, `DESIGN.md`, `DESIGN_SYSTEM.md`, `QA.md`, `RULES.md`). Check `./.specs/`, `./.plans/`, and `.adrs/` for existing specs, plans, and decisions.

Reuse existing conventions and ADRs. If a new requirement conflicts with a recorded decision, surface the conflict explicitly rather than silently overriding it.

## 2. Run the interview (grill-me style)

Ask **one question at a time**. Never batch questions, number a questionnaire, or present multiple decision points in one turn. Read the user's answer, then ask the next single follow-up that attacks the largest remaining ambiguity.

Probe these dimensions until each is settled for the current scope:

- **Outcome:** What changes for the user or business? What observable signal proves success?
- **Scope:** What is in, what is explicitly out, and what is a later phase?
- **Users and flows:** Who acts, what triggers the flow, what is the happy path, and what are the failure/empty/loading states?
- **Data and contracts:** What entities exist, where does data come from, what are the validation rules, and what must be persisted?
- **Interfaces:** For UI, what screens/components/interactions are required, and which accessibility/responsive behaviors matter? For APIs, what are the endpoints, payloads, status codes, and error shapes?
- **Integrations:** Which external services are involved, what can fail, and what is the fallback?
- **Non-functional constraints:** Auth/permissions, security, performance, observability, and backward compatibility.
- **Test seams:** Which behaviors must be covered by unit/integration tests, and which by E2E?
- **Delivery:** What manual QA steps prove the feature works, and what risks or unknowns remain?

For each question, state the ambiguity and its concrete impact on implementation, offer a concrete recommended default when the codebase already implies one, name the trade-off, and demand an explicit confirmation or override. When the user says "whatever you think," propose the specific decision with rationale and get explicit sign-off. Do not treat silence or a terse "confirm" on unstated sub-choices as agreement on consequential choices — surface those sub-choices explicitly first.

Pressure-test every answer. Challenge vague, hedged, or contradictory responses directly ("as needed", "properly", "whatever you think", "sure", an answer that contradicts `.docs/` or existing specs/ADRs): restate what is still undefined, explain why a coder would have to guess, and re-ask in a sharper form. Do not move to a new dimension to escape an unresolved answer; drill until the current one is settled.

## 3. Lock the decisions

Before writing the plan, summarize the decisions in a compact list (decision -> rationale -> impact). Ask the user to confirm or correct them. Do not write the plan or start implementation while a blocking decision is unresolved.

## 4. Write the plan

Save the plan to `./.plans/[spec-file-name]-plan.md` (derive `[spec-file-name]` from the spec name in lowercase kebab-case). Use this structure:

```markdown
# [Feature Name] — Implementation Plan

Source spec: [path or user request]
Status: Draft | Approved

## Objective
[One paragraph: what this delivers and why.]

## Success Criteria
- [Observable, verifiable outcomes.]

## Scope
- In: ...
- Out (non-goals): ...

## Decisions & Assumptions
- [Decision] — [rationale]; [impact].
[Flag decisions that warrant an ADR in .adrs/*.md.]

## Architecture Impact
- Domain slice(s): ...
- Layers touched: application / domain / infrastructure / interface
- Shared module changes: ...
- Data model / API / UI contracts: ...

## Implementation Slices
Ordered vertical slices. For each:
1. [Slice name]
   - Changes: [files/modules]
   - Acceptance criteria: [behaviors]
   - Tests: [unit / integration / E2E seams]

## Validation
- Automated checks from .docs/QA.md: ...
- Manual QA steps: ...

## Risks & Open Questions
- [Risk or open question] — [mitigation or owner]
```

Keep tasks small and verifiable. Every slice should deliver testable behavior, not just scaffolding.

## 5. Report

After writing the plan, report concisely:

1. Architectural decisions (and ADR candidates).
2. The plan file path.
3. Manual QA steps planned.
4. Key assumptions and open questions.

Wait for confirmation before proceeding when invoked as part of a larger workflow.
