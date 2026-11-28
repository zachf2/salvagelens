#!/usr/bin/env node
/**
 * Apply inventory-first + claim-approval migration (+ optional seed) via
 * Supabase Management API. Requires SUPABASE_ACCESS_TOKEN. Never logs the token.
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-inventory-claim-migration.mjs
 *   SUPABASE_ACCESS_TOKEN=sbp_... APPLY_SEED=1 node scripts/apply-inventory-claim-migration.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REF = process.env.SUPABASE_PROJECT_REF || 'suwccopftcgduwlsqtkq';
const token = process.env.SUPABASE_ACCESS_TOKEN;
const applySeed = process.env.APPLY_SEED === '1';

if (!token) {
  console.error(JSON.stringify({ error: 'SUPABASE_ACCESS_TOKEN required' }));
  process.exit(2);
}

const url = `https://api.supabase.com/v1/projects/${REF}/database/query`;

async function runSql(label, sql) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query: sql }),
  });
  const text = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = text;
  }
  const preview =
    typeof parsed === 'string'
      ? parsed.slice(0, 800)
      : JSON.stringify(parsed).slice(0, 800);
  console.log(JSON.stringify({ label, status: res.status, ok: res.ok, preview }));
  return { ok: res.ok, status: res.status, parsed };
}

const steps = [
  ['device_claim_status_enums', '20261127195900', 'device_claim_status_enums'],
  ['inventory_claim_approve', '20261127200000', 'inventory_claim_approve'],
  ['claims_rls_no_recursion', '20261127201000', 'claims_rls_no_recursion'],
  ['community_totals', '20261127202000', 'community_totals'],
  ['unlist_device', '20261127203000', 'unlist_device'],
];

for (const [file, version, name] of steps) {
  const sql = readFileSync(join(ROOT, 'supabase/migrations', `${version}_${file}.sql`), 'utf8');
  const result = await runSql(name, sql);
  if (!result.ok) process.exit(1);
}

await runSql(
  'record_migration',
  `
do $record$
begin
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    begin
      insert into supabase_migrations.schema_migrations (version, name)
      values
        ('20261127195900', 'device_claim_status_enums'),
        ('20261127200000', 'inventory_claim_approve'),
        ('20261127201000', 'claims_rls_no_recursion'),
        ('20261127202000', 'community_totals'),
        ('20261127203000', 'unlist_device')
      on conflict do nothing;
    exception when others then
      raise notice 'could not record migration version: %', sqlerrm;
    end;
  end if;
end
$record$;
`,
);

await runSql(
  'verify_enums',
  `select
     (select exists (
        select 1 from pg_enum e
        join pg_type t on t.oid = e.enumtypid
        where t.typname = 'device_status' and e.enumlabel = 'UNLISTED'
     )) as has_unlisted,
     (select exists (
        select 1 from pg_enum e
        join pg_type t on t.oid = e.enumtypid
        where t.typname = 'claim_status' and e.enumlabel = 'PENDING_APPROVAL'
     )) as has_pending_approval;`,
);

if (applySeed) {
  const seed = readFileSync(join(ROOT, 'supabase/seed.sql'), 'utf8');
  const seedResult = await runSql('seed', seed);
  if (!seedResult.ok) process.exit(2);
}

console.log(JSON.stringify({ done: true, migration: 'inventory_claim_approve' }));
