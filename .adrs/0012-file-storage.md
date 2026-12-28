# ADR 0012: Direct Uploads to a Private Supabase Bucket

Status: Accepted

## Context

Users store PDF and Markdown files of up to 50 MB (`.specs/009-file-storage.md`). The target hosting, Vercel, refuses request bodies over 4.5 MB by default. Supabase Auth is not used (ADR 0006), so Supabase cannot tell which user is asking.

## Decision

- Files are in the private bucket `user-files`, defined in `supabase/config.jsonc`. Their names, owners, and state are in `app.files`.
- The browser sends and downloads files straight from storage, using temporary addresses. The API creates them after checking the session, the owner, and the limits, and it checks each stored file before listing it.
- Features reach storage only through `StorageService` in the API's shared module. `development` and `production` use Supabase, called with `fetch` and a 10-second timeout, without its library. `test` keeps files in memory.
- An upload address lasts 2 hours and cannot be cancelled. A user therefore has one active upload, and at most 2 replaced, refused, or deleted uploads whose address still works. Without this, an account could hide any amount of data past its 500 MB.
- The API remembers removed uploads. The next upload deletes their records and anything sent to them, 1 hour after the address stops working.

## Consequences

- Large files work on Vercel, but an upload takes three requests, and several files are sent one after another.
- After replacing or deleting several recent uploads, a user waits up to 2 hours before starting another.
- Hidden leftovers stay in the bucket if a user never uploads again. A scheduled cleanup can be added when that matters.
- The secret key skips Supabase's access rules, so it must stay in the API, and every query must include the user.
- `supabase start` does not add the bucket to an existing local project, so `infra:up` also runs `supabase seed buckets`. Hosted projects need `supabase seed buckets --remote`, or the bucket created by hand.
