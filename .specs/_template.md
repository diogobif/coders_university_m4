<!--
Copy this file to .specs/[kebab-case-name].md and replace the guidance below with concrete content.
Keep all sections; when a section does not apply, write "N/A" with a short reason.
Remove the Status placeholder and set Draft | Refined | Approved. implement-me sets Implemented once every check passes.
-->

# [Feature Name]

Status: Draft | Refined | Approved | Implemented
Source: [prompt, issue, or conversation]

## Scope
Define the boundaries of the work.

- **In:** what this spec covers.
- **Out:** what is explicitly excluded.
- **Affected areas:** `@apps/...`, `@packages/...`, `.docs/...`

## Context
Describe the current state, constraints, and relevant references. Link `.docs/ARCHITECTURE.md`, `.docs/BUSINESS.md`, `.docs/DEVELOPMENT.md`, `.docs/QA.md`, related specs in `.specs/`, and ADRs in `.adrs/` where applicable. State assumptions explicitly.

## Business necessity
Explain why this work matters to the product and users (see `.docs/BUSINESS.md`): the problem it solves, who benefits, and the impact of not doing it.

## Acceptance Criteria
List observable, verifiable outcomes — avoid vague terms like "fast", "clean", or "working". Cover happy paths, relevant failure/empty states, and the commands or manual checks that prove completion.

- [ ] ...

## What to do
Break the work into concrete, ordered items. Follow `.docs/ARCHITECTURE.md` (domain-oriented vertical slices with application / domain / infrastructure / interface layers) and `.docs/DEVELOPMENT.md`.

1. ...

## What not to do
List explicit non-goals, deferred work, and guardrails that prevent scope creep or architectural drift.

- ...

## Result
Describe the end state: what works, what changed for users, and how to verify it (commands from `.docs/QA.md` and manual QA steps).

## Decisions & Open Questions
Record locked decisions with rationale and impact, plus unresolved questions with an owner.

- **Decision:** ... — *Rationale:* ... ; *Impact:* ...
- **Open question:** ... — *Owner:* ...
