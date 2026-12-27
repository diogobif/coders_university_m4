# ADR 0003: Separate Local LGTM Compose Stack and Supabase CLI

Status: Accepted

## Context

The foundation spec lists local Supabase via `supabase start` and the LGTM Grafana stack under `docker-compose.yml`, with `infra:up`/`infra:down` and `db:migrate` commands. Supabase CLI manages its own container set and would conflict with hand-written Compose service definitions for the same ports.

## Decision

- `docker-compose.yml` defines only a version-pinned `grafana/otel-lgtm:0.44.0` service (Grafana `3002`, OTLP `4317`/`4318`, Prometheus `9090`, Loki `3100`, Tempo `3200`); `infra:up` and `infra:down` wrap `docker compose up -d` and `docker compose down` only.
- Local Supabase is defined in `supabase/config.jsonc` and managed with `supabase start` / `supabase stop`; `bun run db:migrate` runs `supabase migration up` against the local stack.
- `supabase/migrations/20261227000000_initial.sql` is an intentional no-op baseline; product schema belongs in feature migrations.

## Consequences

- No port or lifecycle conflict between Supabase CLI and Docker Compose.
- Full local setup requires two explicit commands (`bun run infra:up` and `supabase start`); documented in `.docs/QA.md`.
