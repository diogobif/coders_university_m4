# Coders University Module 4

TypeScript monorepo managed with Bun workspaces and Turborepo for a platform of role-specific AI agents.

## Apps and Packages

- `apps/api` — Nest.js API (`api`, port 4000); `GET /` returns `{"message":"Hello World"}`.
- `apps/app` — React + Vite web app (`app`, port 5173); `/` renders a "Hello World" heading, with Tailwind CSS v4 and shadcn/ui initialized.
- `@repo/typescript-config` — shared TypeScript configs.

## Tooling

- **Runtime/package manager:** Bun
- **Monorepo:** Turborepo
- **Lint/format/hooks:** OXLint, OXFmt, Lefthook + lint-staged, commitlint
- **Tests:** Vitest, Supertest, Playwright

## Common Commands

```sh
bun install
bun run code:fix      # oxlint --fix across workspaces
bun run lint          # check-only oxlint
bun run format        # oxfmt
bun run types:check   # TypeScript check (alias: check-types)
bun run test          # Vitest unit/smoke tests
bun run test:e2e      # Supertest + Playwright smoke tests
bun run build         # build all apps
bun run dev           # start dev tasks
bun run infra:up      # start local Grafana LGTM stack (docker compose)
bun run infra:down    # stop local Grafana LGTM stack
supabase start        # start local Supabase
bun run db:migrate    # apply local Supabase migrations
supabase stop         # stop local Supabase
```

See `.docs/ARCHITECTURE.md` and `.docs/QA.md` for full details.
