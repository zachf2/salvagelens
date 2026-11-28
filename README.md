# SalvageLens

Turborepo + pnpm monorepo for SalvageLens (Gemini vision + Gemini embeddings · Leaflet · email/password auth · Web Push · hosted Supabase).

## Workspaces

| Path | Role |
|------|------|
| `apps/web` | Next.js 15 App Router PWA (`public/sw.js` + manifest; Account → Install app) |
| `apps/api` | NestJS + Fastify |
| `packages/shared` | Zod contracts + inferred types |

## Quickstart

1. Copy env: `cp .env.example .env` and fill hosted Supabase + API keys.
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`; replaces legacy anon key)
   - `SUPABASE_SECRET_KEY` (`sb_secret_…`; replaces legacy service-role key)
   - Prefer JWKS for API JWT validation; `SUPABASE_JWT_SECRET` is optional/legacy only.
2. Install: `pnpm install`
3. Typecheck: `pnpm typecheck`
4. Shared tests: `pnpm --filter @salvagelens/shared test`
5. Dev: `pnpm --filter @salvagelens/api dev` and `pnpm --filter @salvagelens/web dev`

API health: `curl -s localhost:3001/api/v1/health`

Optional embed-dim probe (defaults to **768** without a key):

```bash
node scripts/probe-embed-dims.mjs
# or: GOOGLE_GENERATIVE_AI_API_KEY=... node scripts/probe-embed-dims.mjs
```

## Deploy API always-on (Fly/Railway)

Run NestJS as **one long-lived process** on Fly.io or Railway (cron expiry + Web Push need a persistent host). Do **not** deploy the API as Vercel serverless.

## Realtime map reads

Harvester map / catalog Realtime intentionally lets authenticated clients `SELECT` non-lockout devices in `AVAILABLE` / `CLAIMED` status (`UNLISTED` stays owner-only). Org wishlist writes stay owner-scoped (`owner_id = auth.uid()`). Scans land in inventory as `UNLISTED` until the owner lists them; claims start as `PENDING_APPROVAL` until the owner approves.

## Notes

- No Discord / Twilio — Web Push (VAPID) only.
- **No OpenAI** — vision and embeddings use Gemini only (`gemini-embedding-001` @ **768** via `EMBEDDING_DIMS`).
- DTOs come from `@salvagelens/shared` Zod schemas (no `any` / `as`).
- AI, iFixit, embeddings, and cron live in NestJS — not Next.js Route Handlers.
- Hazard pipeline: `overrideHazardFromText` → `applyHazardGate`.
