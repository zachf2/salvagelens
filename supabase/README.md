# Supabase (Phase 2)

Migrations, RLS, seed SQL, and hosted project linking land in **Phase 2**.

Do not add `supabase/migrations/*.sql` until Phase 2. Use the hosted Supabase
project as source of truth; CLI (`supabase link` / `db push`) applies migrations
then.

Embedding column width must match `EMBEDDING_DIMS` from `@salvagelens/shared`
(default **768** for Gemini `text-embedding-004`). Confirm with:

```bash
GOOGLE_GENERATIVE_AI_API_KEY=... node scripts/probe-embed-dims.mjs
```
