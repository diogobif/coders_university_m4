# File Storage

Status: Implemented
Source: User request on 2026-12-28. Original prompt:

> if you check the ARCHITECHTURE.md file on .docs you will see that on infrastructure - **File storage (planned):** Supabase Storage
>
> this should not be planned, I need it now.

The user then approved this scope: PDF and Markdown files up to 50 MB, private to the user who uploaded them, with the upload screen in a separate spec. Refined through an interview on the same day, and updated while planning.

## Scope

- **In:**
  - A private Supabase Storage bucket for user files, defined in `supabase/config.jsonc`.
  - A `StorageService` in the API's shared module, with a Supabase provider and a fake provider for tests.
  - A `files` slice in `apps/api` that records who owns each file, with endpoints to start and finish an upload, and to list, download, and delete the user's own files.
  - Uploads and downloads that go straight between the browser and storage, using temporary addresses created by the API.
  - A limit of 500 MB and one active upload per user, and the cleanup of uploads that were never finished.
  - PDF (`.pdf`) and Markdown (`.md`) files up to 50 MB each.
  - New environment variables for the Supabase address and secret key.
  - An ADR, and `.docs/ARCHITECTURE.md` describing file storage as current instead of planned.
- **Out:**
  - Any page in `apps/app`, including the upload screen (a separate spec).
  - Reading, extracting, or indexing file contents, and giving files to agents.
  - Sharing files between users, folders, versions, renaming, and restoring deleted files.
  - Resuming a failed upload, scheduled cleanup, and different limits per user.
  - Other file types, image processing, and virus scanning.
  - The hosted Supabase project and production hosting.
- **Affected areas:** `apps/api`, `supabase/` (settings and one migration), `.env.example`, `.docs/ARCHITECTURE.md`, `.docs/QA.md`, `.adrs/`, and `bun.lock` if a library is added.

## Context

- **Depends on:** None. Sessions and private endpoints already exist (`005-confirm-account`, `006-sign-in`).
- **Current state:** the Storage service runs locally as part of `bun run infra:up`, at `http://127.0.0.1:54321/storage/v1`. It has no buckets, and no code uses it. `supabase/config.jsonc` limits files to 50 MiB.
- **Removed library:** `004-sign-up` removed `@supabase/supabase-js` because nothing used it, and allows a later spec to add it back for file storage.
- **Authentication:** the project does not use Supabase Auth (`.adrs/0006-own-authentication.md`), so Supabase cannot tell which user is asking. The API must check ownership itself. The secret key skips Supabase's access rules, so it must stay in the API.
- **Hosting limit:** the target is Vercel (`.docs/ARCHITECTURE.md`), whose functions accept request bodies up to 4.5 MB by default. A larger body gets a 413 response. The same limit applies to responses that are not streamed. Files therefore do not pass through the API.
- **Units:** 1 MB is 1,048,576 bytes, as in the 50 MiB limit of `supabase/config.jsonc`.
- **Upload addresses:** tested against local storage on 2026-12-28. An address lasts 2 hours and cannot be cancelled. It accepts one file, refuses more than 50 MB or another type, and does not check the size that was requested. If the stored file is deleted, the address accepts a file again.
- **Terms:** an upload is *active* from its start until it is finished, replaced, or 2 hours old. A *removed* upload is one that was replaced, failed its check, or whose file was deleted. It *waits* until its address stops working.
- **Existing patterns:** `EmailService` hides its provider and has a fake one for tests (`.adrs/0008-email-service.md`). Tables are in the `app` schema, which Supabase's data API does not expose.
- **Tests:** automated tests run without Docker or Supabase (`.docs/QA.md`), so real storage is checked by hand.

## Business necessity

`.docs/BUSINESS.md` lists PDF and Markdown files among the sources that agents use as context. Files must be stored safely, and belong to someone, before anything can read them. Without this, neither the upload screen nor file-based agents can be built.

## Acceptance Criteria

Uploading:

- [x] A signed-in user can ask to upload a file by giving its name, type, and size, and receives a temporary address that accepts only that file.
- [x] After the file is sent to that address and the upload is finished through the API, the file appears in the user's list with its name, type, size, and upload date. This works for a PDF and a Markdown file of up to 50 MB.
- [x] A request for any other type, an empty file, or a file over 50 MB is refused with the standard error shape, and no address is created.
- [x] When an upload is finished, the API checks the stored file: it exists, its size is within the limit and matches the request, and its beginning matches its type (a PDF signature, or readable UTF-8 text for Markdown). A file that fails is deleted from the bucket, and the user gets an error.
- [x] Finishing the same upload twice does not create a second file, and a user cannot finish another user's upload.
- [x] Two files with the same name can be stored, and neither replaces the other.

Limits:

- [x] An upload that would take the user over 500 MB is refused with an error saying that their storage is full. One that reaches exactly 500 MB is accepted.
- [x] Deleting a file frees its space immediately.
- [x] A user has at most one active upload, also when two start at the same time. Starting another replaces it: the old one can no longer be finished, and its space is free.
- [x] A user can have at most 2 removed uploads waiting. Starting an upload that would leave more than 2 waiting is refused with 429 and "Too many uploads. Try again later.", and the active upload is kept. Deleting a file is always allowed.

Unfinished uploads:

- [x] An unfinished upload never appears in the list and cannot be downloaded.
- [x] After 2 hours, it can no longer be finished. Once the address of a replaced or removed upload has not worked for 1 hour, which leaves time for a slow upload to arrive, the next upload that the user starts deletes its record and anything stored for it.
- [x] If that cleanup fails, the new upload still works, and the cleanup is tried again at the next one.

Reading and deleting:

- [x] `GET /api/v1/files` returns only the user's own files, newest first, and an empty list when there are none.
- [x] A user can get a temporary address for their own file that downloads it with its original name and unchanged contents. The address stops working after 5 minutes.
- [x] Deleting a file permanently removes it from the list and from the bucket.
- [x] If storage cannot be reached, the API returns an error in the standard shape, and a file is not reported as stored or deleted when it is not.

Privacy:

- [x] Every endpoint returns 401 without a session. Using another user's file returns the same 404 as a file that does not exist.
- [x] The bucket is private: opening a file's address without a valid signature fails.
- [x] The secret key never appears in a response, in logs, or in the web app's build. File names and temporary addresses never appear in logs.
- [x] The `files` table cannot be read or changed through Supabase's data API.

Configuration and quality:

- [x] `bun run infra:up` creates the bucket on a new machine without manual steps.
- [x] The API refuses to start when a required storage variable is missing, and names the variable. `.env.example` lists the variables and says where to find the values.
- [x] `bun run test` and `bun run test:e2e` pass without Docker, Supabase, or an internet connection, and the other checks in `.docs/QA.md` pass.
- [x] The whole flow is checked once against local Supabase, including a file close to 50 MB, a file larger than the size that was requested, two uploads started at the same time, and a file sent again to the address of a deleted one.
- [x] A page at the address in `WEB_URL` is allowed to send a file to the temporary address.
- [x] `.docs/ARCHITECTURE.md` no longer calls file storage planned, and an ADR records the decisions.

## What to do

1. Define the private bucket in `supabase/config.jsonc`, with its size limit and allowed types.
2. Add the storage environment variables to the configuration and to `.env.example`.
3. Create `StorageService` in the API's shared module with the Supabase and fake providers.
4. Add the `files` table, which also records unfinished uploads, and its migration.
5. Create the `files` slice with its use cases, ownership checks, limits, cleanup, and endpoints.
6. Cover the rules with unit tests and the endpoints with Supertest.
7. Check the flow against local Supabase, then update the documentation and write the ADR.

## What not to do

- Do not give the web app the secret key or let it choose where a file is stored.
- Do not send file contents through the API, except the beginning of a stored file when checking it.
- Do not make the bucket or any file public.
- Do not use Supabase Auth or add `app` to the exposed schemas.
- Do not trust the name, type, or size sent by the browser without checking them.
- Do not use the original file name as the storage path.
- Do not add a scheduler or queue for the cleanup.
- Do not build an upload page or read file contents for agents.

## Result

The API can store, list, download, and delete a user's PDF and Markdown files, and nobody else can reach them. To verify by hand, start the infrastructure and the API, sign in, ask for an upload address, send a file to it, and finish the upload. Find the file in the bucket in Supabase Studio, download it, and delete it. Then check that a second user gets a 404 for it.

## Decisions & Open Questions

- **Decision:** Accept only PDF and Markdown files, up to 50 MB each. — *Rationale:* they are the file types `.docs/BUSINESS.md` lists as agent sources; approved by the user. ; *Impact:* other types need a later spec.
- **Decision:** A file is private to the user who uploaded it. — *Rationale:* approved by the user; there are no teams yet. ; *Impact:* the API checks the owner on every request.
- **Decision:** The upload screen is a separate spec. — *Rationale:* keeps this one small; approved by the user. ; *Impact:* this spec is verified through the API only.
- **Decision:** The browser sends and downloads files straight from storage, using temporary addresses that the API creates after checking the session, the owner, and the limits. — *Rationale:* Vercel refuses request bodies over 4.5 MB by default, so 50 MB files cannot pass through the API; replaces the first approved scope, in which they did. ; *Impact:* an upload takes three requests: start, send, and finish. The secret key stays in the API.
- **Decision:** Each user can store 500 MB. The limit is the same for everyone and set in one place in the code. — *Rationale:* anyone can sign up, and one account must not fill the storage. ; *Impact:* users with many large files must delete some.
- **Decision:** One active upload per user, and a new one replaces it. — *Rationale:* chosen by the user while planning; nobody is locked out after closing a tab. ; *Impact:* several files are sent one after another, and uploads in two tabs cancel each other. Replaces the earlier rule that unfinished uploads reserve space for 2 hours.
- **Decision:** At most 2 removed uploads can wait for their address to stop working. — *Rationale:* chosen by the user; addresses cannot be cancelled, so without a limit an account could hide any amount of data. ; *Impact:* after replacing or deleting several recent uploads, a user waits up to 2 hours before starting another.
- **Decision:** Uploads that were never finished are cleaned up when the user starts another upload. — *Rationale:* needs no scheduled job, which the project does not have. ; *Impact:* a hidden file can stay in the bucket if the user never uploads again.
- **Decision:** Download addresses last 5 minutes. — *Rationale:* long enough to start a download, and limits the use of a leaked address. ; *Impact:* anyone with the address can use it until it expires.
- **Decision:** Deleting is permanent. — *Rationale:* simplest rule, and it frees space immediately. ; *Impact:* the upload screen should ask for confirmation.
- **Decision:** Check the beginning of each stored file as well as its name, type, and size. — *Rationale:* catches renamed files without sending the whole file through the API. ; *Impact:* it is not a virus scan, and damage later in the file is not found.
- **Decision:** Allow duplicate names. — *Rationale:* each file has its own identifier. ; *Impact:* the upload screen shows the upload date to tell them apart.
- **Decision:** Tests use a fake storage provider. — *Rationale:* tests must run without Docker or Supabase. ; *Impact:* real uploads are checked by hand against local Supabase.
- **Decision:** Call the Storage API with `fetch`, without `@supabase/supabase-js`. — *Rationale:* only a few requests are needed, and the email providers already work this way. ; *Impact:* no new library.
- **Open questions:** None.
