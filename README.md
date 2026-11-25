# SalvageLens

Turborepo + pnpm monorepo for SalvageLens (Gemini vision · Leaflet · magic-link auth · Web Push · hosted Supabase).

## Workspaces

| Path | Role |
|------|------|
| `apps/web` | Next.js 15 App Router PWA |
| `apps/api` | NestJS + Fastify |
| `packages/shared` | Zod contracts + inferred types |

## Quickstart

1. Copy env: `cp .env.example .env` and fill hosted Supabase + API keys.
2. Install: `pnpm install`
3. Typecheck: `pnpm typecheck`
4. Shared tests: `pnpm --filter @salvagelens/shared test`
5. Dev: `pnpm --filter @salvagelens/api dev` and `pnpm --filter @salvagelens/web dev`

API health: `curl -s localhost:3001/api/v1/health`

## Notes

- No Discord / Twilio — Web Push (VAPID) only.
- DTOs come from `@salvagelens/shared` Zod schemas (no `any` / `as`).
- AI, iFixit, embeddings, and cron live in NestJS — not Next.js Route Handlers.
