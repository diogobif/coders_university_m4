# File Storage — Implementation Plan

Source spec: `.specs/009-file-storage.md`
Status: Approved

## Objective

Let a signed-in user store, list, download, and delete private PDF and Markdown files through the API, so that the upload screen and file-based agents can be built on it.

## Success Criteria

- The acceptance criteria in the spec are met.
- File contents never pass through the API, except the first 1 KB when a stored file is checked.
- `bun run test` and `bun run test:e2e` pass without Docker, Supabase, or an internet connection.

## Scope

- In: everything under "In" in the spec.
- Out (non-goals): any page in `apps/app`, reading files for agents, scheduled cleanup, and the hosted Supabase project.

## Decisions & Assumptions

- **Storage calls:** `fetch` with a 10-second timeout and the `apikey` header, as the email providers do. No new library.
- **Provider choice:** `development` and `production` use Supabase, and `test` keeps files in memory. ADR `0012-file-storage.md` records this, the direct uploads, and the limits.
- **Settings:** `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, required in development and production. `supabase status` hides the local secret key because Supabase Auth is off. It is a fixed default of the Supabase CLI, but GitHub refuses a push that contains it, so `.env.example` leaves it empty and gives the command that prints it.
- **Existing `.env`:** the API will not start without the new settings, so add both lines to the user's `.env` with the local values and change nothing else in it.
- **Bucket:** `user-files`, private, 50 MiB, only `application/pdf` and `text/markdown`, in `supabase/config.jsonc`. If `supabase start` does not create it in an existing local project, `infra:up` also runs `supabase seed buckets`.
- **Storage path:** `<user id>/<file id>`. The original name is only in the database and in the download address.
- **Names:** 1 to 255 characters after trimming, without slashes or control characters, ending in `.pdf` or `.md` in any letter case. The type must match the ending.
- **One active upload:** a partial unique index allows it, as for sessions. Starting an upload locks the user's row, so that simultaneous starts run one after the other.
- **Waiting uploads:** replaced, failed, and deleted uploads keep their record with `removed_at` until the address stops working. A start is refused when it would leave more than 2 waiting.
- **Cleanup:** runs in `BackgroundTasks` after the answer to a new upload. It removes the stored object first and then the record. It waits 1 hour longer than the address, so that a slow upload that began in time is also removed.
- **Order of deletion:** the object first and then the record, so that a file is never reported as deleted while it is still stored. Deleting an object that is already gone counts as success, so a failed deletion can be repeated.
- **Finishing:** check the size, type, and first 1 KB, then mark the file as stored only if the upload is still active. Finishing again returns the same file.
- **Units:** 50 MB and 500 MB are 52,428,800 and 524,288,000 bytes.

## Architecture Impact

- Domain slice(s): new `files` slice in `apps/api`, in all four layers.
- Shared module changes: `StorageService`, its providers, the settings, and one more case in the error filter.
- Data model: table `app.files` with `id`, `user_id`, `name`, `type`, `size`, `created_at`, `address_expires_at`, `stored_at`, and `removed_at`.
- API, all private:
  - `POST /api/v1/files` `{name, type, size}` → 201 `{id, uploadUrl, expiresAt}`; 400 `validation_failed`; 409 `storage_full`; 429 `too_many_uploads`
  - `POST /api/v1/files/:id/finish` → 200 `{file}`; 404 `not_found`; 409 `file_not_received`, after which the user can still send the file; 422 `invalid_file`
  - `GET /api/v1/files` → 200 `{files: [{id, name, type, size, uploadedAt}]}`
  - `GET /api/v1/files/:id/download` → 200 `{url, expiresAt}`; 404
  - `DELETE /api/v1/files/:id` → 204; 404
  - Any endpoint → 503 `storage_unavailable` when storage does not answer
- UI: none.

## Implementation Slices

Each slice starts with failing tests.

1. Storage service and bucket
   - Changes: settings, `.env.example`, the bucket, `StorageService` with the Supabase and fake providers, and the 503 error.
   - Acceptance criteria: missing settings are named at startup; a new machine gets the bucket; the key, file names, and addresses stay out of logs.
   - Tests: unit for the settings, and for the provider with simulated answers, including timeouts and missing files.
2. Starting and finishing an upload
   - Changes: the table and migration, the file rules, both use cases, the repository, and the endpoints.
   - Acceptance criteria: valid files are stored; wrong types, sizes, names, and contents are refused; finishing twice is harmless; other users get 404.
   - Tests: unit for the file rules and content check; Supertest for each answer.
3. Listing, downloading, and deleting
   - Changes: three use cases and endpoints.
   - Acceptance criteria: only the owner's finished files, newest first; the original name; permanent deletion; storage failures.
   - Tests: Supertest with two users, unfinished uploads, and a failing provider.
4. Limits and cleanup
   - Changes: the 500 MB limit, replacing the active upload, the limit of 2 waiting uploads, and the cleanup.
   - Acceptance criteria: exactly 500 MB is accepted and one byte more is not; a replaced upload cannot be finished; the third waiting upload is refused; expired uploads are cleaned up, and again after a failure.
   - Tests: Supertest with changed dates in the database.
5. Documentation and local check
   - Changes: ADR 0012, `.docs/ARCHITECTURE.md`, and `.docs/QA.md`.
   - Acceptance criteria: the spec's manual checks pass against local Supabase, with a temporary script that is not committed.

## Validation

- Automated checks from `.docs/QA.md`: `code:fix`, `format`, `lint`, `check-types`, `test`, `test:e2e`, and `build`.
- Against local Supabase, by the implementer: a 50 MB file, a file larger than requested, two simultaneous starts, a file sent again to the address of a deleted one, and sending from the web app's address.
- Manual QA steps (by the user):
  1. Run `bun run infra:up` and find the private `user-files` bucket in Supabase Studio.
  2. Run `bun run db:migrate` and `bun run dev`, and check that the API starts.
  3. With a session, start an upload, send a PDF to the address, finish it, and find it in the list and in the bucket.
  4. Download it, delete it, and check that it is gone from both.

## Risks & Open Questions

- With 2 waiting uploads, a user who replaces or deletes several recent uploads waits up to 2 hours — the number is one constant and easy to raise.
- On Vercel, the cleanup may stop when the response is sent (ADR 0011) — it is tried again at the next upload.
- The list has no pages — add them when users have many small files.
- The hosted Supabase project is not tested — check the size limit and the key there before the first deployment.
- Open questions: none.
