# Supabase (Phase 2)

Hosted Supabase is the source of truth. CLI (`supabase link` / `db push`) applies
`migrations/`; `seed.sql` runs on `db reset --linked` (destructive).

| Path | Purpose |
|------|---------|
| `migrations/20261124120000_init.sql` | extensions, enums, tables, HNSW/GIST, CHECK, RPCs, RLS, Realtime, storage |
| `migrations/20261127120000_real_app_product_lock.sql` | `devices.image_url`, catalog RLS (no public lockouts), withdraw/depot RPCs, `device-images` bucket |
| `seed.sql` | wishlists, catalog + inventory devices (with images), depots, demo auth users |
| `config.jsonc` | local CLI config (`db.seed.sql_paths`) |

If the web app errors with `column devices.image_url does not exist`, the real-app migration is not on hosted yet. Apply with:

```bash
npx supabase db push
# or:
SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-real-app-migration.mjs
# optional reseed: APPLY_SEED=1 …
```

Or run in Dashboard → SQL:

```sql
alter table public.devices add column if not exists image_url text;
```

(Full migration also updates RLS/RPCs — prefer `db push` / the script over the one-liner alone.)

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
