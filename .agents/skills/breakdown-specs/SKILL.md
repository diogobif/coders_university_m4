---
name: breakdown-specs
description: Split a broad prompt into an ordered set of small Draft specs in .specs/, each implemented later on its own branch. Use when a request covers several features, such as a full authentication flow, a CRUD for several entities, or a whole product area, or when the user asks to break work into specs. Use create-spec instead for a single feature. Do not write code or implementation plans.
---

# Breakdown Specs

Turn one broad prompt into small specs that can be reviewed, implemented, and merged one at a time. The split is the valuable part: get it approved as a list before creating any file, because a wrong split is cheap to fix as a list and expensive to fix across files.

## 1. Load context first

- Read `.docs/AGENTS.md` and the relevant documents in `.docs/`, at least `BUSINESS.md` and `ARCHITECTURE.md`.
- Read every spec in `.specs/` and the ADRs in `.adrs/`, and inspect the code the prompt touches.
- Note what already exists or is already specified. Leave it out of the split and tell the user.

## 2. Find the split

A spec is one thing a user can do or manage from start to finish, small enough to review in one branch.

- **User flows:** one spec per flow. Authentication becomes sign-up, confirm account, sign-in, and reset password, not one "auth" spec.
- **CRUD:** one spec per entity, covering list, create, edit, and delete. Give an operation its own spec only when it has rules of its own, such as inviting a user by email or importing products from a file, and say why.
- **Never split by technical layer.** "Create the database tables" delivers nothing a user can test. Put shared groundwork in the first spec that needs it.
- **Order by dependency.** Every spec comes after the ones it depends on. When two are independent, put the more valuable one first.

Then check the size:

- **One spec is enough:** say so, suggest `/create-spec` with the prompt, and stop.
- **More than 8 specs:** group them into phases that each deliver something usable, with at most 8 specs per phase. Show all phases, but create only the first. The later ones need another run, when more is known.

## 3. Settle the shared decisions

Interview the user only about decisions that affect more than one spec, such as the login method or who owns the data. Follow the interview rules in the `refine-spec` skill: one question at a time, with a recommendation and its trade-off.

- Skip anything already answered by the prompt, `.docs/`, the ADRs, or the code.
- A point that affects a single spec is not asked now. It becomes an open question in that spec's draft.
- If an answer changes the split, update it.

## 4. Get the list approved

Show the list in implementation order:

| # | Spec | Outcome | Depends on |
|---|---|---|---|
| 004 | `sign-up` | A visitor can create an account | None |

Number from the next free number in `.specs/`. Include the shared decisions, what was left out and why, and any later phases.

Ask the user to approve it. They can add, remove, merge, split, or reorder items. After any change, show the updated list and ask again. Create no files before approval.

## 5. Create the drafts

For each approved item, in order, invoke the `create-spec` skill in its draft-only mode and pass:

- the number and name
- the outcome
- the specs it depends on
- the shared decisions that affect it
- the original prompt, quoted

Then check the set as a whole: no two specs cover the same work, every dependency exists, and shared decisions are worded the same everywhere.

## 6. Commit the drafts together

Invoke the `commit-and-push` skill. Propose one commit with all the drafts on a branch named after the topic, such as `docs/authentication-specs`. It asks the user for approval.

## 7. Report

Report concisely:

1. The specs created, in order, with their dependencies.
2. The shared decisions.
3. What was left out, and any later phases.
4. The next step: merge the drafts branch, then run `/implement-me <first spec>`, which refines the draft before planning.

Do not refine, plan, or implement any of the created specs.
