# Breakdown Specs Skill

Status: Implemented
Source: User request on 2026-12-27: "we need a new skill, it should be called `breakdown-specs`. The idea is to get a prompt and break it in many specs using the `create-spec` skill. The idea is to understand how to break the initial prompt in smaller specs that will be implemented one at a time. For example: a prompt to implement the authentication flow, it should implement sign-in, sign-up, confirm-account, forget-password etc.., so each feature should be one spec. The same for a Crud for users, products, etc..." Refined through an interview on the same day.

## Scope

- **In:**
  - A project skill `breakdown-specs`, callable as `/breakdown-specs <prompt>`, that splits a broad prompt into an ordered list of small specs, gets the user's approval of the list, creates each one as a Draft through `create-spec`, and commits them together through `commit-and-push`.
  - A draft-only mode in `create-spec`, used by `breakdown-specs`.
  - A check in `implement-me` that runs `refine-spec` first when the spec is still a Draft.
  - Documenting the skill in the agent guide and project rules.
- **Out:**
  - Refining, planning, or implementing the created specs.
  - An overview or roadmap file.
  - Changing the spec template.
  - Creating issues or tasks in external tools.
- **Affected areas:** `.agents/skills/breakdown-specs/` (new), `.agents/skills/create-spec/SKILL.md`, `.agents/skills/implement-me/SKILL.md`, `.gitignore`, `.docs/AGENTS.md`, `.docs/RULES.md`, and the local link in `.claude/skills/`. No changes to `apps/*` or `packages/*`.

## Context

- **Existing workflow:** `create-spec` turns one prompt into one numbered spec in `.specs/`, then always runs `refine-spec`, which interviews the user one question at a time. `implement-me` executes one named spec and does not check its status. `commit-and-push` proposes a branch and commits, and asks for approval once (`.adrs/0005-branch-and-push-policy.md`).
- **Conflict resolved by this spec:** using `create-spec` unchanged would mean one full interview per spec before any work starts, so a draft-only mode is added.
- **Skills:** project-authored skills live in `.agents/skills/<name>/` with `SKILL.md` and `agents/openai.yaml`, need an exception in `.gitignore`, and are linked into `.claude/skills/`, which is not committed.
- **Numbering:** specs are numbered in sequence; `000` to `003` are in use.
- **Architecture:** `.docs/ARCHITECTURE.md` asks for domain-oriented vertical slices.

## Business necessity

The next product work, such as authentication, agents, and connectors (`.docs/BUSINESS.md`), is broad. A single spec for a whole area is hard to review, plan, and merge. Small ordered specs keep every branch reviewable and let the user stop, reorder, or drop parts without undoing work.

## Acceptance Criteria

Splitting:

- [x] For the prompt "implement the authentication flow", the proposal contains separate specs for at least sign-up, account confirmation, sign-in, and password reset, with each spec listed after the ones it depends on.
- [x] For the prompt "CRUD for users and products", the proposal contains one spec per entity. An operation has its own spec only when it has rules of its own, and the proposal says why.
- [x] Every proposed spec is one thing a user can do or manage from start to finish. None covers only a technical layer, such as "create the database tables".
- [x] For a prompt that fits in one spec, the skill creates nothing and suggests `create-spec`.
- [x] For a prompt that needs more than 8 specs, the skill proposes phases and creates only the first phase, with at most 8 specs.
- [x] Work already covered by an existing spec or by the code is left out, and the user is told.

Interview and approval:

- [ ] The interview asks one question at a time and covers only decisions that affect more than one spec.
- [x] The list shows each spec's number and name, a one-sentence outcome, and its dependencies.
- [ ] No file is created before the user approves the list. The user can add, remove, merge, split, or reorder items, and sees the updated list before approving it.

Created specs:

- [x] After approval, `.specs/` has one file per item, numbered in implementation order from the next free number, following `.specs/_template.md`, with `Status: Draft` and no `TODO` placeholders.
- [x] Each spec's Context lists the specs it depends on, and its Source quotes the original prompt.
- [x] Shared decisions appear under Decisions in every spec they affect. Undecided points specific to one spec are listed as open questions with an owner.
- [ ] The skill then runs `commit-and-push`, which proposes one commit with all the drafts on a branch such as `docs/authentication-specs`.

Changes to existing skills:

- [ ] `create-spec` run on its own still runs `refine-spec`. In draft-only mode it stops after writing the draft and asks no questions.
- [ ] `implement-me` runs `refine-spec` before planning when the spec's status is Draft, and behaves as before for Refined and Approved specs.
- [x] The skill is tracked by git, available as `/breakdown-specs` in Claude Code, and described in `.docs/AGENTS.md` and `.docs/RULES.md`.
- [x] The checks in `.docs/QA.md` pass.

## What to do

1. Add the draft-only mode to `create-spec` and the Draft check to `implement-me`.
2. Create the `breakdown-specs` skill following the existing skill structure, with this flow: read the context, interview on shared decisions, propose the list, get approval, create the drafts, and run `commit-and-push`.
3. Add its exception to `.gitignore` and its link in `.claude/skills/`.
4. Update `.docs/AGENTS.md` and `.docs/RULES.md`.
5. Verify the behavior in a temporary copy with an authentication prompt, a CRUD prompt, a prompt too small to split, and a prompt that needs phases, so no test specs enter this repository.

## What not to do

- Do not write code, plans, or ADRs for the specs it creates, and do not start implementing them.
- Do not duplicate the drafting, interview, or commit rules of `create-spec`, `refine-spec`, and `commit-and-push`; refer to them.
- Do not change how `create-spec` behaves when the user runs it directly.
- Do not create an overview file.

## Result

One broad prompt becomes an approved, ordered set of Draft specs, committed on their own branch. After merging it, the user implements them one at a time with `implement-me`, which refines each one first. To verify manually, run `/breakdown-specs implement the authentication flow`, check the proposed list, and decline it: no files should be created.

## Decisions & Open Questions

- **Decision:** Create every spec as a Draft and refine each one just before implementing it. — *Rationale:* avoids a series of interviews up front, and later answers can use what was learned from earlier specs. ; *Impact:* one short interview per breakdown, then one per spec.
- **Decision:** A spec is one thing a user can do or manage from start to finish, small enough to review in one branch. A CRUD is one spec per entity, split only when an operation has rules of its own. — *Rationale:* one spec per operation adds overhead for little review benefit. ; *Impact:* most entities are one spec.
- **Decision:** Record order and dependencies in the specs themselves. — *Rationale:* no second file to keep in sync. ; *Impact:* shared decisions are repeated in each affected spec, and reordering later may mean renaming files.
- **Decision:** Commit the drafts together on their own branch. — *Rationale:* they are backed up and available to every later branch. ; *Impact:* one extra merge per breakdown.
- **Decision:** Approve the list before creating files. — *Rationale:* a wrong split is cheap to fix as a list. ; *Impact:* one approval in addition to the one for the commit.
- **Decision:** Limit the interview to shared decisions. — *Rationale:* keeps the first session short. ; *Impact:* points specific to one spec stay open until it is refined.
- **Decision:** Add a draft-only mode to `create-spec`. — *Rationale:* reuses its drafting rules without its interview. ; *Impact:* direct use is unchanged.
- **Decision:** `implement-me` refines Draft specs first. — *Rationale:* makes sure refinement is not skipped. ; *Impact:* applies to every Draft spec, not only those from a breakdown.
- **Decision:** Create at most 8 specs per breakdown, and split bigger prompts into phases. — *Rationale:* avoids many drafts that go out of date. ; *Impact:* later phases need another run.
- **Open questions:** None.
