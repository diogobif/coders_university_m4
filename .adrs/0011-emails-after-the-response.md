# ADR 0011: Answer First and Send Reset Emails Afterwards

Status: Accepted

## Context

Requesting a password reset (`.specs/007-reset-password.md`) must not reveal whether an email has an account. Looking up the account and sending an email take time and can fail, so doing them during the request would give the answer away.

## Decision

- `POST /api/v1/auth/forgot-password` only validates the email, records the attempt, and answers. Every email gets the same answer.
- The account lookup, the token, and the email run afterwards through `BackgroundTasks` in the API's shared module. A task starts once the current work, including the response, is done.
- A failed task is logged with its name and without personal data. A request whose email failed does not count toward the limits.
- Shutting down waits for running tasks before the database closes. Tests wait for them in the same way.
- Sign-up still sends its email during the request, because it always sends one and can tell the user when that fails.

## Consequences

- The user is not told when a reset email cannot be sent, and has to request it again.
- Tasks are kept in memory: a crash loses them. A queue is not worth its cost for an email that the user can request again.
- On Vercel, work may stop once the response is sent. Before deploying there, `BackgroundTasks` must pass its tasks to the platform's "wait until" feature.
