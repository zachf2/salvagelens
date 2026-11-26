# Supabase (Phase 2)

Hosted Supabase is the source of truth. CLI (`supabase link` / `db push`) applies
`migrations/`; `seed.sql` runs on `db reset --linked` (destructive).

| Path | Purpose |
|------|---------|
| `migrations/20261124120000_init.sql` | extensions, enums, tables, HNSW/GIST, CHECK, RPCs, RLS, Realtime, storage |
| `seed.sql` | wishlists, router + microwave devices, depots, demo auth users |
| `config.jsonc` | local CLI config (`db.seed.sql_paths`) |

Embedding columns are `extensions.vector(768)` matching `EMBEDDING_DIMS`.
Regenerate seed vectors:

```bash
node scripts/gen-seed-embeddings.mjs
# uses GOOGLE_GENERATIVE_AI_API_KEY or apps/api/.env
```

Probe dims:

```bash
node scripts/probe-embed-dims.mjs
```

Link + push:

```bash
npx supabase link --project-ref <PROJECT_REF>
npx supabase db push
```
