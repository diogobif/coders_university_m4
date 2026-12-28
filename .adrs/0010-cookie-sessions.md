# ADR 0010: Cookie Sessions and Private Endpoints by Default

Status: Accepted

## Context

Confirming an account signs the user in (`.specs/005-confirm-account.md`), and sign-in and password reset will use the same sessions. The product allows one active session per user, and a replaced device must stop working at once.

## Decision

- Sessions are rows in `app.sessions`. The cookie holds 32 random bytes, and the table stores only their SHA-256 hash.
- A partial unique index allows one active session per user. Starting a session locks the user's row, ends the active session as `replaced`, and inserts the new one in one transaction. `DrizzleSessions` also accepts a transaction, so that a session starts together with other changes or not at all.
- A session ends after 7 days without use and after 30 days at most. It is extended at most once an hour, and the cookie is sent again when that happens.
- The cookie is `HttpOnly`, `SameSite=Lax`, and `Path=/`, without a `Domain`. In production it is also `Secure` and named `__Host-session`; elsewhere it is `session`.
- A global guard requires an active session on every endpoint. `@Public()` opts out.
- Requests that change data are refused when `Origin` is not the origin of `WEB_URL`. Without an `Origin`, `Sec-Fetch-Site` must be absent, `same-origin`, or `none`.
- Ended sessions keep their reason. When a user starts a session, their sessions older than 30 days are deleted.

## Consequences

- A session can be ended at once, at the cost of a database query on every private request.
- Forgetting `@Public()` closes an endpoint instead of exposing it.
- The web app and the API must share one address: the Vite proxy locally, and an equivalent rule in production.
- The web app works only at the address in `WEB_URL`. Opening `127.0.0.1` when it says `localhost` makes the API refuse every form.
- Sessions of users who never return stay in the table.
