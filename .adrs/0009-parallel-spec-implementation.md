# ADR 0009: Parallel Spec Implementation with Worktrees

Status: Accepted

## Context

Specs were implemented one at a time, with the user present for each one. Independent specs can be built together, but background subagents cannot ask the user questions, agents sharing one folder overwrite each other, and the browser tests use fixed ports.

## Decision

- `orchestrate-me` runs one background subagent per spec, each in its own git worktree in `.claude/worktrees/` and on its own branch.
- All specs are refined and all plans approved before the first subagent starts.
- A spec waits for the specs it depends on and branches from their work. Two specs that both change the database run one after the other.
- There is no limit on subagents, but only one at a time runs the full checks and commits.
- Launching a range approves local commits of validated work. Pushes are approved once, at the end. This is an exception to ADR 0005.
- Specs get the status `Implemented`, so that finished ones are skipped.

## Consequences

- Independent specs finish sooner, but a chain of dependent specs still runs one after another.
- The user sees commits after they are made, though nothing leaves the machine without approval.
- A dependent branch contains the commits of its dependencies, so branches must be merged in order.
- Each worktree installs its own packages, which costs time and disk space.
