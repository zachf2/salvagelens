#!/usr/bin/env node
/**
 * Apply (or refresh) supabase/seed.sql on hosted Supabase via Management API.
 * Idempotent upserts for profiles/wishlists/devices; deletes+reinserts depots by name.
 * Requires SUPABASE_ACCESS_TOKEN. Never logs the token.
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-seed-hosted.mjs
 *
 * Optional:
 *   SUPABASE_PROJECT_REF=suwccopftcgduwlsqtkq  (default)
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
const seed = readFileSync(join(ROOT, 'supabase/seed.sql'), 'utf8');

const res = await fetch(url, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  body: JSON.stringify({ query: seed }),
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
    label: 'seed',
    project_ref: REF,
    status: res.status,
    ok: res.ok,
    preview,
  }),
);

if (!res.ok) process.exit(1);

const verify = await fetch(url, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  body: JSON.stringify({
    query: `
select
  (select count(*)::int from public.profiles) as profiles,
  (select count(*)::int from public.devices) as devices,
  (select count(*)::int from public.devices where hazard_tier = 'HIGH_VOLTAGE_LOCKOUT') as lockouts,
  (select count(*)::int from public.ewaste_depots) as depots,
  (select count(*)::int from public.wishlists) as wishlists;
`,
  }),
});
const verifyText = await verify.text();
console.log(
  JSON.stringify({
    label: 'verify_counts',
    status: verify.status,
    ok: verify.ok,
    body: verifyText.slice(0, 800),
  }),
);

console.log(JSON.stringify({ done: true, geography: 'Greater Sudbury' }));
