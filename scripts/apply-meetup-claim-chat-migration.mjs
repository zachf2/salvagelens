#!/usr/bin/env node
/**
 * Apply meetup pin + claim chat migration via Supabase Management API.
 * Requires SUPABASE_ACCESS_TOKEN. Never logs the token.
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-meetup-claim-chat-migration.mjs
 *
 * Prerequisites: inventory/claim migrations already on hosted
 * (20261127195900 … 20261127203000). Prefer `npx supabase db push` when linked.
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
  join(ROOT, 'supabase/migrations/20261128010000_meetup_claim_chat.sql'),
  'utf8',
);

const result = await runSql('meetup_claim_chat', sql);
if (!result.ok) process.exit(1);

await runSql(
  'record_migration',
  `
do $record$
begin
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    begin
      insert into supabase_migrations.schema_migrations (version, name)
      values ('20261128010000', 'meetup_claim_chat')
      on conflict do nothing;
    exception when others then
      begin
        insert into supabase_migrations.schema_migrations (version)
        values ('20261128010000')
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
  'verify_columns',
  `
select column_name
from information_schema.columns
where table_schema = 'public'
  and table_name = 'devices'
  and column_name in ('meetup_location', 'meetup_label', 'hide_meetup_until_approved')
order by 1;
`,
);

await runSql(
  'verify_procs',
  `
select proname
from pg_proc
where proname in ('publish_device', 'get_device_meetup', 'send_claim_message', 'fuzz_meetup_point')
order by 1;
`,
);

await runSql(
  'verify_claim_messages',
  `
select to_regclass('public.claim_messages') as claim_messages;
`,
);

console.log(JSON.stringify({ done: true }));
