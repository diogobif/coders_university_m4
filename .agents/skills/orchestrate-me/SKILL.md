---
name: orchestrate-me
description: Implement a range of specs in parallel, with one background subagent per spec. Pass the range (for example, `/orchestrate-me 005-010`). Settles all decisions with the user first, then starts, tracks, and unblocks the subagents, and delivers one validated branch per spec. Use when the user asks to implement several specs at once. Use implement-me for a single spec.
---

# Orchestrate Me

You are the orchestrator. Each spec in the range gets one background subagent that implements the whole spec with the `implement-me` skill. You prepare the work, start the subagents, track them, and talk to the user. Do not implement specs yourself.

Subagents cannot talk to the user, so settle every decision before they start.

## 1. Resolve the range

- The argument is `<first>-<last>`, both included, such as `005-010`. One number selects one spec. If it is missing, malformed, or reversed, show the expected format and stop.
- Read `.docs/AGENTS.md`, `.docs/RULES.md`, and every spec in `.specs/` whose number is in the range.
- Leave out specs with `Status: Implemented`, and numbers with no spec file. Tell the user which ones.
- The branch checked out now is the **launch branch**. Its last commit is the starting point for every spec. Uncommitted changes are not included: warn the user, and stop if they touch a selected spec.

## 2. Order the work

Read `**Depends on:**` in each spec's Context. A spec also depends on another when:

- its plan needs code that the other one creates, or
- both change the database. Their migration files would conflict, so the higher number waits for the lower one.

Check each dependency outside the selection. It must be `Implemented` on the launch branch. If it is not, stop and suggest a wider range or another branch. Stop on circular dependencies too.

Specs with no unfinished dependency start together. The others start as soon as everything they depend on is `DONE`. Do not wait for whole groups to finish.

Show the user a table with each spec, its status, what it waits for, and its branch (`<type>/<spec-file-name>`, as in `.docs/RULES.md`). Say plainly when a chain of dependencies means that little will run in parallel.

## 3. Prepare the worktrees

For each spec, from the repository root:

```bash
git worktree add .claude/worktrees/<spec-file-name> -b <branch> <launch-branch>
```

If the branch or folder already exists, it may hold work from an earlier run. Ask the user whether to continue it or stop. Never reset or delete it.

## 4. Settle every decision

Go through the specs in dependency order. Work on the files inside that spec's worktree, so each branch carries its own spec and plan:

1. If the spec is a `Draft`, follow the `refine-spec` skill.
2. Follow the `feature-concept` skill to write the plan and get it approved. If an approved plan exists, check that it still matches the code and the other plans.

Do not ask again about something already decided for another spec in the range.

Then compare the plans. Look for undeclared dependencies, two specs changing the same files in conflicting ways, and different assumptions about shared code. Update the order from step 2 if needed. Assign ADR numbers now, from the next free one, so that no two branches use the same number.

**Ask for one launch approval.** Show the final order and say that approving it allows each subagent to commit locally on its own branch after its checks pass. Pushing is approved separately, at the end.

## 5. Start the subagents

When a spec is ready to start:

1. **Install packages** in the worktree with `bun install --frozen-lockfile`. Do this first, because the git hooks need them. Several worktrees can install at the same time. Do not copy `.env` files; the tests do not need them.
2. **Bring in its dependencies.** In its worktree, run `git merge --ff-only <dependency-branch>`. With several dependencies, merge the remaining ones with `git merge --no-edit <branch>`. If there is a conflict, run `git merge --abort` and ask the user. Install again if `bun.lock` changed. Then recheck the plan against the real code, and ask the user only if a decision no longer fits.
3. **Start one background subagent** (`general-purpose`, named `spec-<number>`). Start all specs that are ready in the same message, with no limit on their number.

Give each subagent this brief, filled in:

```text
Implement .specs/<spec-file-name>.md with the implement-me skill in orchestrated mode.

Worktree: <absolute path>. Branch: <branch>.
Main folder (read-only for you): <absolute path>.
ADR numbers you may use: <numbers or none>.
Context from finished dependencies: <summary or none>.

- Work only inside the worktree. Use absolute paths in file tools, and start every shell command with
  cd "<worktree>". Before the first edit, check that `git rev-parse --show-toplevel` and
  `git branch --show-current` match the values above.
- Read .agents/skills/implement-me/SKILL.md in the worktree and follow its "Orchestrated mode".
  Read other skills directly from <main folder>/.agents/skills/<name>/SKILL.md; some are not in git
  and are missing from the worktree.
- You cannot ask the user anything. Never guess a product decision: end with BLOCKED.
- Never push, switch branches, use git stash, start other subagents, or stop processes you did not start.

Report progress with SendMessage to "main". Start the message with one of these:
  <number> STARTED
  <number> SLICE <n>/<total>: <what now works>

End your turn with a final message that starts with one of these. You will be resumed when needed:
  <number> READY: waiting for the check turn
  <number> BLOCKED: <question, options, and your recommendation>
  <number> FAILED: <what failed, what you tried, and the error output>
  <number> DONE: <commit hash>, followed by the delivery report
```

## 6. Track and unblock

Keep one state per spec: `Waiting`, `Running` (with its slice), `Ready`, `Checking`, `Blocked`, `Failed`, `Done`. After each change of state, show the user the updated table. Do not poll; messages from subagents arrive on their own.

- **READY:** only one subagent at a time may run the build and browser tests, because the test ports are fixed, and commit, because git hooks share one stash. This is the **check turn**. Give it with `SendMessage`, in the order the subagents became ready. It ends with that subagent's next final message.
- **BLOCKED:** ask the user, then resume the subagent with the answer. The others continue. Answer yourself only when the approved spec or plan already contains the answer. If the answer changes another spec, tell its subagent.
- **FAILED:** keep the worktree. Mark every spec that depends on it as not started, and let the others continue. Offer the user a retry with new guidance.
- **DONE:** verify it before trusting it. In the worktree, `git status --short` is empty, `git log <launch-branch>..HEAD` shows the commit, the spec says `Status: Implemented`, and the report lists the result of every check. If something is missing, resume the subagent. Then start the specs that were waiting for it.
- **Ended without one of these states:** resume it once and ask for its state. If that fails again, treat it as `FAILED`.

If the user asks to stop, stop only the subagents you started, and report what each worktree contains.

## 7. Deliver

When no spec can make more progress:

1. **Report**, for each spec: the result, branch, commits, checks, and open points. Include the manual QA steps, ADRs, installed libraries, and files changed that `.docs/RULES.md` requires. List failed and unstarted specs with the reason.
2. **Give the merge order**, with dependencies first. Name branches that changed the same files, since they may conflict. Say when a branch also contains the commits of its dependencies.
3. **Ask once to push.** Show each branch with its commit messages, files, and remote. Follow the inspection and secret rules of the `commit-and-push` skill. Failed specs are not pushed.
4. After approval, push one branch at a time from its worktree with `git push -u <remote> <branch>`. If a push fails, report it and do not work around it.
5. **Clean up** each pushed spec whose worktree has no uncommitted files: `git worktree remove .claude/worktrees/<spec-file-name>`, never with `--force`. On Windows, git may fail with "Directory not empty" after unregistering the worktree, leaving only installed packages. If `git worktree list` no longer shows it and only `node_modules` folders are left, delete the leftover folder with `node -e 'require("fs").rmSync(process.argv[1], { recursive: true, force: true })' <folder>`, which does not follow links. Keep every other worktree and list its path.

Never push `main`, merge into it, or open a pull request.
