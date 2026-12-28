# ADR 0003: Separate Local LGTM Compose Stack and Supabase CLI

Status: Accepted

## Context

The foundation spec lists local Supabase via `supabase start` and the LGTM Grafana stack under `docker-compose.yml`, with `infra:up`/`infra:down` and `db:migrate` commands. Supabase CLI manages its own container set and would conflict with hand-written Compose service definitions for the same ports.

## Decision

- `docker-compose.yml` defines only a version-pinned `grafana/otel-lgtm:0.44.0` service (Grafana `3002`, OTLP `4317`/`4318`, Prometheus `9090`, Loki `3100`, Tempo `3200`); Supabase services are not copied into it.
- Local Supabase is defined in `supabase/config.jsonc` and managed with `supabase start` / `supabase stop`.
- `infra:up` starts both stacks and `infra:down` stops both, each through its own tool. `bun run db:migrate` runs `supabase migration up` against the local stack.
- `supabase/migrations/20261227000000_initial.sql` is an intentional no-op baseline; product schema belongs in feature migrations.

## Consequences

- No port or lifecycle conflict between Supabase CLI and Docker Compose.
- One command starts all local infrastructure (updated 2026-12-28; it used to take two). Grafana also starts when only the database is needed; `bunx supabase start` avoids that.
