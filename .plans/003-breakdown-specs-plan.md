# Breakdown Specs Skill — Implementation Plan

Source spec: `.specs/003-breakdown-specs.md`
Status: Approved

## Objective

Add a `/breakdown-specs` project skill that turns one broad prompt into an approved, ordered set of Draft specs, and adjust `create-spec` and `implement-me` so drafts can be created without an interview and are always refined before they are implemented.

## Success Criteria

- The four test prompts in slice 3 produce the splits the spec requires, and nothing is created before approval.
- `create-spec` behaves as before when run directly, and `implement-me` as before for Refined and Approved specs.
- The skills, `.docs/AGENTS.md`, and `.docs/RULES.md` describe the same workflow.

## Scope

- **In:** the new skill, the draft-only mode, the Draft check, the `.gitignore` exception, the local link, and docs.
- **Out (non-goals):** an overview file, template changes, plans or code for created specs, helper scripts, and changes to `refine-spec`, `feature-concept`, `commit-and-push`, `apps/*`, or `packages/*`.

## Decisions & Assumptions

- **Product decisions** are locked in the spec and are not reopened here.
- **Draft-only mode is an explicit instruction from the calling skill** — `breakdown-specs` passes `draft-only` with the item's name, number, outcome, dependencies, shared decisions, and original prompt. `create-spec` never infers the mode, so direct use cannot skip the interview by accident.
- **Instructions only, no helper script** — splitting a prompt needs judgment, as in spec 002.
- **No new ADR** — this changes the spec workflow, not the architecture; the spec records the decisions.
- **Assumption:** the user merges the drafts branch before implementing the first spec, as described in the spec.

## Architecture Impact

- **Domain slice(s):** none; this is workflow tooling.
- **Layers touched:** none of application / domain / infrastructure / interface.
- **Shared module changes:** none.
- **Data model / API / UI contracts:** none. The contract between the skills is the draft-only input described above.

## Implementation Slices

1. **Adjust the existing skills**
   - Changes: draft-only mode in `create-spec`; the Draft check in step 2 of `implement-me`.
   - Acceptance criteria: draft-only mode writes a complete Draft and asks nothing; direct use still runs `refine-spec`; `implement-me` refines a Draft before planning.
   - Tests: walk through both paths of each skill in slice 3.

2. **Create `breakdown-specs` and document it**
   - Changes: `SKILL.md`, `agents/openai.yaml`, the `.gitignore` exception, the `.claude/skills/` link, `.docs/AGENTS.md`, and `.docs/RULES.md`.
   - Acceptance criteria: splitting, interview, approval, and creation rules from the spec; the skill is tracked and listed in Claude Code.
   - Tests: review the documents against the spec.

3. **Verify with four prompts in a temporary copy**
   - Prompts: "implement the authentication flow"; "CRUD for users and products"; one small enough for a single spec; one that needs phases.
   - Checks: the proposed lists; that nothing exists before approval; and, for the authentication prompt, the created files' numbering, sections, status, dependencies, and source.
   - Changes in the repository: only ticked acceptance criteria and fixes to the skills.

## Validation

- **Automated checks from `.docs/QA.md`:** `bun run lint`, `bunx oxfmt --check`, `bun run types:check`, `bun run test`, `bun run test:e2e`, `bun run build`.
- **Manual QA steps:** run `/breakdown-specs implement the authentication flow`, check the list, and decline it; no files should be created.

## Risks & Open Questions

- **The agent testing the skill also wrote it, and answers are simulated** — the first real run is the independent check.
- **Splits can vary between runs** — the approval step lets the user correct them.
- **Open questions:** none.
