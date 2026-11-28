#!/usr/bin/env node
/**
 * Apply user_presence migration via Supabase Management API.
 * Requires SUPABASE_ACCESS_TOKEN. Never logs the token.
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-user-presence-migration.mjs
 *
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
  join(ROOT, 'supabase/migrations/20261128120000_user_presence.sql'),
  'utf8',
);

const result = await runSql('user_presence', sql);
if (!result.ok) process.exit(1);

console.log(JSON.stringify({ done: true, migration: '20261128120000_user_presence' }));
