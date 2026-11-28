#!/usr/bin/env node
/**
 * Apply migration + seed via Supabase Management API (HTTPS).
 * Requires SUPABASE_ACCESS_TOKEN in env. Never logs the token.
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-hosted-via-mgmt-api.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REF = process.env.SUPABASE_PROJECT_REF || 'suwccopftcgduwlsqtkq';
const token = process.env.SUPABASE_ACCESS_TOKEN;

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
  console.log(
    JSON.stringify({
      label,
      status: res.status,
      ok: res.ok,
      preview,
    }),
  );
  return { ok: res.ok, status: res.status, parsed };
}

const migInit = readFileSync(
  join(ROOT, 'supabase/migrations/20261124120000_init.sql'),
  'utf8',
);
const migRealApp = readFileSync(
  join(ROOT, 'supabase/migrations/20261127120000_real_app_product_lock.sql'),
  'utf8',
);
const migDeviceClaimEnums = readFileSync(
  join(ROOT, 'supabase/migrations/20261127195900_device_claim_status_enums.sql'),
  'utf8',
);
const migInventoryClaim = readFileSync(
  join(ROOT, 'supabase/migrations/20261127200000_inventory_claim_approve.sql'),
  'utf8',
);
const migClaimsRls = readFileSync(
  join(ROOT, 'supabase/migrations/20261127201000_claims_rls_no_recursion.sql'),
  'utf8',
);
const migCommunityTotals = readFileSync(
  join(ROOT, 'supabase/migrations/20261127202000_community_totals.sql'),
  'utf8',
);
const migUnlist = readFileSync(
  join(ROOT, 'supabase/migrations/20261127203000_unlist_device.sql'),
  'utf8',
);
const migMeetupChat = readFileSync(
  join(ROOT, 'supabase/migrations/20261128010000_meetup_claim_chat.sql'),
  'utf8',
);
const seed = readFileSync(join(ROOT, 'supabase/seed.sql'), 'utf8');

const migResult = await runSql('migration_init', migInit);
if (!migResult.ok) process.exit(1);

const realAppResult = await runSql('migration_real_app', migRealApp);
if (!realAppResult.ok) process.exit(1);

// Enum ADD VALUE must commit before later statements use the labels.
const enumResult = await runSql(
  'migration_device_claim_status_enums',
  migDeviceClaimEnums,
);
if (!enumResult.ok) process.exit(1);

const inventoryClaimResult = await runSql(
  'migration_inventory_claim_approve',
  migInventoryClaim,
);
if (!inventoryClaimResult.ok) process.exit(1);

const claimsRlsResult = await runSql(
  'migration_claims_rls_no_recursion',
  migClaimsRls,
);
if (!claimsRlsResult.ok) process.exit(1);

const communityTotalsResult = await runSql(
  'migration_community_totals',
  migCommunityTotals,
);
if (!communityTotalsResult.ok) process.exit(1);

const unlistResult = await runSql('migration_unlist_device', migUnlist);
if (!unlistResult.ok) process.exit(1);

const meetupChatResult = await runSql(
  'migration_meetup_claim_chat',
  migMeetupChat,
);
if (!meetupChatResult.ok) process.exit(1);

// Best-effort: mark migrations applied so future db push skips them
await runSql(
  'record_migration',
  `
do $record$
begin
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    begin
      insert into supabase_migrations.schema_migrations (version)
      values
        ('20261124120000'),
        ('20261127120000'),
        ('20261127195900'),
        ('20261127200000'),
        ('20261127201000'),
        ('20261127202000'),
        ('20261127203000'),
        ('20261128010000')
      on conflict do nothing;
    exception when others then
      begin
        insert into supabase_migrations.schema_migrations (version, name)
        values
          ('20261124120000', 'init'),
          ('20261127120000', 'real_app_product_lock'),
          ('20261127195900', 'device_claim_status_enums'),
          ('20261127200000', 'inventory_claim_approve'),
          ('20261127201000', 'claims_rls_no_recursion'),
          ('20261127202000', 'community_totals'),
          ('20261127203000', 'unlist_device'),
          ('20261128010000', 'meetup_claim_chat')
        on conflict do nothing;
      exception when others then
        raise notice 'could not record migration version: %', sqlerrm;
      end;
    end;
  end if;
end
$record$;
`,
);

const seedResult = await runSql('seed', seed);
if (!seedResult.ok) process.exit(2);

await runSql(
  'verify_ext',
  "select extname from pg_extension where extname in ('vector','postgis') order by 1;",
);
await runSql(
  'verify_procs',
  "select proname from pg_proc where proname in ('match_device_to_wishlists','create_claim','publish_device','approve_claim','reject_claim','get_device_meetup','send_claim_message') order by 1;",
);
await runSql(
  'verify_wishlists',
  'select org_name, radius_m from public.wishlists order by org_name;',
);
await runSql(
  'verify_devices',
  'select brand, model, hazard_tier::text as hazard_tier, jsonb_array_length(teardown_steps) as steps from public.devices order by brand;',
);

console.log(JSON.stringify({ done: true }));
