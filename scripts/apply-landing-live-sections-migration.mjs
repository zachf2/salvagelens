#!/usr/bin/env node
/**
 * Apply landing live-sections migration via Supabase Management API.
 * Requires SUPABASE_ACCESS_TOKEN. Never logs the token.
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-landing-live-sections-migration.mjs
 *
 * Prerequisites: community_totals + devices.image_url already on hosted.
 * Prefer `npx supabase db push` when linked.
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
  console.log(JSON.stringify({ label, status: res.status, ok: res.ok, preview }));
  return { ok: res.ok, status: res.status, parsed };
}

const sql = readFileSync(
  join(ROOT, 'supabase/migrations/20261128020000_landing_live_sections.sql'),
  'utf8',
);

const result = await runSql('landing_live_sections', sql);
if (!result.ok) process.exit(1);

await runSql(
  'record_migration',
  `
do $record$
begin
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    begin
      insert into supabase_migrations.schema_migrations (version, name)
      values ('20261128020000', 'landing_live_sections')
      on conflict do nothing;
    exception when others then
      begin
        insert into supabase_migrations.schema_migrations (version)
        values ('20261128020000')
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

await runSql(
  'verify_procs',
  `
select proname
from pg_proc
where proname in ('landing_catalog_preview', 'landing_depots', 'community_totals')
order by 1;
`,
);

console.log(JSON.stringify({ done: true }));
