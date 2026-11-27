#!/usr/bin/env node
const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF || 'suwccopftcgduwlsqtkq';
if (!token) {
  console.error(JSON.stringify({ error: 'SUPABASE_ACCESS_TOKEN required' }));
  process.exit(2);
}
const url = `https://api.supabase.com/v1/projects/${ref}/database/query`;
async function q(label, sql) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query: sql }),
  });
  const text = await res.text();
  const preview = text.length > 800 ? text.slice(0, 800) + '...[truncated]' : text;
  console.log(JSON.stringify({ label, status: res.status, ok: res.ok, preview }));
  if (!res.ok) process.exitCode = 1;
}
await q(
  'tables',
  "select tablename from pg_tables where schemaname='public' and tablename in ('profiles','devices','inferred_parts','wishlists','claims','push_subscriptions','impact_events','ewaste_depots') order by 1;",
);
await q(
  'procs',
  "select proname from pg_proc where proname in ('match_device_to_wishlists','create_claim') order by 1;",
);
await q(
  'ext',
  "select extname from pg_extension where extname in ('vector','postgis') order by 1;",
);
await q('wishlists', 'select org_name, radius_m from public.wishlists order by org_name;');
await q(
  'devices',
  'select brand, model, hazard_tier::text as hazard_tier, jsonb_array_length(teardown_steps) as steps from public.devices order by brand;',
);
await q('depots', 'select count(*)::int as depot_count from public.ewaste_depots;');
await q(
  'migration_history',
  'select version from supabase_migrations.schema_migrations order by version;',
);
