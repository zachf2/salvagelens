# Supabase (Phase 2)

Hosted Supabase is the source of truth. CLI (`supabase link` / `db push`) applies
`migrations/`; `seed.sql` runs on `db reset --linked` (destructive).

Default hosted project ref: `suwccopftcgduwlsqtkq` (override with `SUPABASE_PROJECT_REF`).

Geography: **Greater Sudbury, Ontario**. Seed targets **5 devices per demo user**
(exactly **1** `HIGH_VOLTAGE_LOCKOUT` each; lockouts stay inventory-only). Depots are
real municipal / known Sudbury disposal sites.

| Path | Purpose |
|------|---------|
| `migrations/20261124120000_init.sql` | extensions, enums, tables, HNSW/GIST, CHECK, RPCs, RLS, Realtime, storage |
| `migrations/20261127120000_real_app_product_lock.sql` | `devices.image_url`, catalog RLS (no public lockouts), withdraw/depot RPCs, `device-images` bucket |
| `migrations/20261127123000_impact_leaderboard.sql` | impact / leaderboard |
| `migrations/20261127195900_device_claim_status_enums.sql` | Add `UNLISTED` + `PENDING_APPROVAL` enum values (separate txn before use) |
| `migrations/20261127200000_inventory_claim_approve.sql` | Inventory-first listing + claim approve/reject RPCs / RLS |
| `migrations/20261127201000_claims_rls_no_recursion.sql` | Claims owner select via `viewer_owns_device` (breaks devices↔claims RLS recursion) |
| `migrations/20261127202000_community_totals.sql` | Public `community_totals()` for landing stats |
| `migrations/20261127203000_unlist_device.sql` | Owner unlist: `AVAILABLE` → `UNLISTED` (back to inventory, not delete) |
| `migrations/20261128010000_meetup_claim_chat.sql` | Meetup pin on publish, hide-until-approved fuzzing, `claim_messages` + censorship RPC |
| `migrations/20261128020000_landing_live_sections.sql` | Public `landing_catalog_preview` + `landing_depots` for marketing page |
| `migrations/20261128120000_user_presence.sql` | `user_presence` for away-only Web Push (client heartbeats; Nest skips push while visible) |
| `seed.sql` | Sudbury wishlists, 5 devices/user (+ images), Sudbury depots, demo auth users |
| `config.jsonc` | local CLI config (`db.seed.sql_paths`) |

## Refresh hosted seed (Zach)

Needs a personal access token from [Supabase Account → Access Tokens](https://supabase.com/dashboard/account/tokens)
(`sbp_…`). Do **not** commit the token.

```bash
# Seed only (idempotent upserts + depot replace-by-name):
SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-seed-hosted.mjs

# Or seed after real-app migration:
SUPABASE_ACCESS_TOKEN=sbp_... APPLY_SEED=1 node scripts/apply-real-app-migration.mjs

# Full migration + seed via Management API:
SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-hosted-via-mgmt-api.mjs
```

CLI alternative (destructive reset of linked DB):

```bash
npx supabase link --project-ref suwccopftcgduwlsqtkq
npx supabase db reset --linked
```

Or paste `supabase/seed.sql` into Dashboard → SQL Editor and run.

## Migrations

Inventory-first listing + claim approval (enums `UNLISTED`, `PENDING_APPROVAL`, publish/approve/reject RPCs):

```bash
npx supabase db push
# or:
SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-inventory-claim-migration.mjs
# optional seed refresh:
SUPABASE_ACCESS_TOKEN=sbp_... APPLY_SEED=1 node scripts/apply-inventory-claim-migration.mjs
```

Meetup pin + claim chat (`meetup_location`, hide-until-approved, `claim_messages`, `send_claim_message`):

```bash
npx supabase db push
# or (meetup migration only; inventory migrations must already be on hosted):
SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-meetup-claim-chat-migration.mjs
```

Landing live sections (`landing_catalog_preview`, `landing_depots`; needs `community_totals` already present):

```bash
npx supabase db push
# or:
SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-landing-live-sections-migration.mjs
```

User presence (away-only Web Push; `user_presence` heartbeats):

```bash
npx supabase db push
# or:
SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-user-presence-migration.mjs
```

If the web app errors with `column devices.image_url does not exist`, the real-app migration is not on hosted yet. Apply with:

```bash
npx supabase db push
# or:
SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-real-app-migration.mjs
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
# Note: generator emits the base seed; keep/merge the Sudbury 5-per-user enrichment in seed.sql.
```

Probe dims:

```bash
node scripts/probe-embed-dims.mjs
```

Link + push:

```bash
npx supabase link --project-ref suwccopftcgduwlsqtkq
npx supabase db push
```
