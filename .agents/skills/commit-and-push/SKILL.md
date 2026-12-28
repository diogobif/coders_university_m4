---
name: commit-and-push
description: Review all pending git changes, propose a branch and Conventional Commits messages that credit Claude in plain text, then commit and push after one approval. Use when the user asks to commit, push, or save finished work, and as the last step of implement-me.
---

# Commit and Push

Turn pending changes into reviewed commits on a branch and push them. A push cannot be cleanly undone, so inspect everything first and change nothing until the user approves.

These rules always apply:

- Never commit to or push `main`.
- Never use `--no-verify`, `--force`, `--force-with-lease`, `--amend`, or a rebase.
- Never open a pull request, merge, create a remote, or change git credentials.
- Before approval (except in orchestrated mode), run only commands that read. Do not stage files or create a branch.

## Orchestrated mode

Use this mode only when `implement-me` runs in its own orchestrated mode. The user approved local commits when launching the range, and approves the pushes later. Follow steps 1, 2, and 4 on the current branch, skip the approval in step 5, then commit as in step 6 without pushing. If a file must be held back or a hook fails and the cause is unclear, do not commit; report it to the orchestrator.

## 1. Inspect

Run from the repository root:

```bash
git status --short --branch --untracked-files=all
git diff HEAD
git log --oneline -10
git remote -v
```

- Read the diff and the content of every untracked text file. For large generated files, such as `bun.lock`, the diff summary (`git diff HEAD --stat`) is enough.
- If there is a remote, run `git ls-remote --heads <remote>`. Note whether it can be reached and whether it has `main`. Use `origin` unless the branch already tracks another remote.
- Find unpushed commits with `git log --oneline @{upstream}..HEAD`, or `git log --oneline main..HEAD` when the branch has no upstream.

If nothing is pending:

- **Unpushed commits on a branch other than `main`:** propose pushing them, then continue from step 5.
- **Unpushed commits on `main`:** report them and explain that the user pushes `main`. Stop.
- **No unpushed commits:** report that there is nothing to do. Stop.

## 2. Hold back unsafe files

Leave these out of every commit and list each one with the reason:

- **Suspected secrets:** `.env*` files (except examples such as `.env.example`), private keys and certificates, credential files, and any file containing a real-looking token, password, or key. Name the file and the kind of secret, but never repeat its value.
- **Generated files:** build output, caches, logs, and test results. Suggest a `.gitignore` entry, but do not add it without approval.

Known local development defaults, such as Grafana's `admin` password in `docker-compose.yml`, may be committed. Mention them in the proposal.

When unsure, hold the file back and ask.

## 3. Choose the branch

- **On `main`:** a new branch named `<type>/<spec-name>` when the work comes from a spec (`feat/002-commit-and-push`), otherwise `<type>/<short-description>` (`fix/login-error`). Use lowercase kebab-case and the type of the main commit. If the name is taken, ask.
- **On a branch that matches the work:** stay on it. A branch matches a spec when it contains that spec's number and name.
- **On a branch that belongs to a different spec:** stop and ask whether to create the new branch from the current one, which also brings in that spec's unmerged work, or to commit to the current branch. Wait for the answer before making the proposal.

## 4. Plan the commits

- Default to one commit. A finished spec is always one commit with its code, tests, docs, spec, plan, and ADR.
- Split only when changes clearly belong to separate pieces of work. Split by whole file; a file with mixed changes goes into the commit it fits best. Order the commits so that each one builds on the previous.
- Follow the commit rules in `.docs/RULES.md`: `type(optional-scope): description`, with a header of at most 100 characters. Describe what changed, in the imperative and starting in lowercase, without a final period.
- Add a short body when the header does not explain why the change was made.
- End every message with a blank line and a plain-text line naming the Claude model that did the work. Never use a `Co-Authored-By:` trailer or an email address, because GitHub turns those into a second commit author. The user must be the only author:

```text
Co-authored with Claude Opus 5.6
```

## 5. Ask once

Show one proposal containing:

1. The branch, and whether it is new.
2. Each commit: its full message and its files. Group files by folder when there are many, and give the count.
3. Files held back and why, plus any local defaults that will be committed.
4. Where it will be pushed. If there is no remote, or it cannot be reached, say so and offer to commit locally only. If the remote has no `main`, say that the user should first run `git push -u <remote> main`.

Then ask for approval in one question that names the actions. An approval covers only what was shown: if files change, or the user edits the plan, show the updated proposal and ask again. If the user declines, stop without changing anything.

## 6. Commit and push

After approval:

1. Create the branch if needed: `git switch -c <branch>`.
2. If files outside the first commit are already staged, unstage everything with `git reset -q`. This keeps the working files as they are.
3. For each commit, stage only its files with `git add -A -- <paths>`, compare `git diff --cached --name-only` with the approved list, and commit with the message from a temporary file outside the repository: `git commit -F <file>`.
4. Push with `git push -u <remote> <branch>`, unless the user approved a local commit only.

If a hook, commit, or push fails, stop and report the error and which commits already exist locally. Do not work around it. Fixing the cause changes the content, so it needs a new proposal.

## 7. Report

Check the result with `git status --short --branch` and `git log --oneline -5`, then report:

- the branch, and each commit's hash and header
- whether it was pushed, and where; never call it pushed unless `git push` succeeded
- files still pending or held back
- the next step: the user reviews and merges the branch
