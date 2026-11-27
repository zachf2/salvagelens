#!/usr/bin/env node
/**
 * Generate Gemini embedding vectors for supabase/seed.sql (768-d).
 *
 * Prefers GOOGLE_GENERATIVE_AI_API_KEY from the environment, else loads
 * apps/api/.env (never prints the key). On success, rewrites seed.sql with
 * real 768-d vectors. If the key is missing or the API fails, writes
 * zero-vector placeholders and documents that in the seed header.
 *
 * Model: gemini-embedding-001 with outputDimensionality=768 (matches
 * packages/shared EMBEDDING_DIMS). text-embedding-004 is no longer listed
 * on the current Generative Language API for this key.
 *
 * Usage:
 *   node scripts/gen-seed-embeddings.mjs
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DIMS = 768;
const MODEL = 'gemini-embedding-001';

const TEXTS = {
  wishlist_sudbury: 'stepper motor NEMA PSU robotics',
  wishlist_makerspace: 'Arduino Raspberry Pi sensors PCB salvage',
  wishlist_repair: 'laptop display panel battery repair parts',
  part_router_pcb: 'Wi-Fi router main PCB board',
  part_router_psu: '12V wall wart PSU power supply',
  part_router_antenna: 'Wi-Fi antenna RF OTHER',
  part_microwave_pcb: 'microwave control board PCB low similarity',
};

function loadApiKey() {
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    return process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  }
  const envPath = join(ROOT, 'apps', 'api', '.env');
  if (!existsSync(envPath)) return null;
  const raw = readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^GOOGLE_GENERATIVE_AI_API_KEY\s*=\s*(.*)$/);
    if (m) {
      let v = m[1].trim();
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      ) {
        v = v.slice(1, -1);
      }
      return v || null;
    }
  }
  return null;
}

function zeroVector() {
  return Array.from({ length: DIMS }, () => 0);
}

function toSqlVector(values) {
  if (values.length !== DIMS) {
    throw new Error(`Expected ${DIMS} dims, got ${values.length}`);
  }
  return `'[${values.join(',')}]'::extensions.vector`;
}

async function embedOne(apiKey, text) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:embedContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: `models/${MODEL}`,
      content: { parts: [{ text }] },
      outputDimensionality: DIMS,
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Gemini embed failed (${res.status}): ${body.slice(0, 200)}`);
  }
  const json = await res.json();
  const values = json?.embedding?.values;
  if (!Array.isArray(values) || values.length !== DIMS) {
    throw new Error(
      `Unexpected embedding length: ${Array.isArray(values) ? values.length : typeof values}`,
    );
  }
  return values;
}

async function main() {
  const apiKey = loadApiKey();
  /** @type {Record<string, number[]>} */
  const vectors = {};
  let source = 'zero-placeholders';
  let note =
    'GOOGLE_GENERATIVE_AI_API_KEY missing — seed uses zero-vector placeholders (768-d). Re-run: node scripts/gen-seed-embeddings.mjs';

  if (apiKey) {
    try {
      for (const [key, text] of Object.entries(TEXTS)) {
        vectors[key] = await embedOne(apiKey, text);
      }
      source = 'gemini-embedding-001';
      note =
        'Embeddings generated via Gemini gemini-embedding-001 outputDimensionality=768. Regenerate with: node scripts/gen-seed-embeddings.mjs';
    } catch (err) {
      console.error(String(err));
      for (const key of Object.keys(TEXTS)) {
        vectors[key] = zeroVector();
      }
      source = 'zero-placeholders-after-api-error';
      note =
        'Gemini embed failed — seed falls back to zero-vector placeholders. Fix the key/network and re-run scripts/gen-seed-embeddings.mjs';
    }
  } else {
    for (const key of Object.keys(TEXTS)) {
      vectors[key] = zeroVector();
    }
  }

  const jsonPath = join(ROOT, 'supabase', 'seed-embeddings.json');
  writeFileSync(
    jsonPath,
    JSON.stringify(
      {
        dims: DIMS,
        model: MODEL,
        source,
        texts: TEXTS,
        // omit full vectors from committed JSON when zero? always write for tooling
        vectors,
      },
      null,
      2,
    ),
  );

  const seed = buildSeedSql(vectors, note, source);
  const seedPath = join(ROOT, 'supabase', 'seed.sql');
  writeFileSync(seedPath, seed);

  console.log(
    JSON.stringify({
      wrote: ['supabase/seed.sql', 'supabase/seed-embeddings.json'],
      dims: DIMS,
      source,
      keys: Object.keys(vectors),
    }),
  );
}

function buildSeedSql(vectors, note, source) {
  const v = (key) => toSqlVector(vectors[key]);

  // Fixed demo UUIDs (documented for magic-link judges)
  const ORG_ID = '11111111-1111-4111-8111-111111111111';
  const DONOR_ID = '22222222-2222-4222-8222-222222222222';
  const HARVESTER_ID = '33333333-3333-4333-8333-333333333333';
  const WL_SUDBURY = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const WL_MAKER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const WL_REPAIR = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const DEV_ROUTER = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const DEV_MICRO = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

  return `-- SalvageLens Phase 2 seed
-- ${note}
-- embedding_source=${source} dims=${DIMS}
--
-- Demo auth users (magic-link these emails after seed, or create via Dashboard):
--   robotics@example.edu  → org profile ${ORG_ID} (Sudbury Robotics; Enable Push before matching demo)
--   donor@example.com     → donor ${DONOR_ID}
--   harvester@example.com → harvester ${HARVESTER_ID}
-- Seed inserts auth.users + profiles with these fixed UUIDs for local/hosted reset.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Auth users + profiles
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change
)
values
  (
    '00000000-0000-0000-0000-000000000000',
    '${ORG_ID}',
    'authenticated',
    'authenticated',
    'robotics@example.edu',
    extensions.crypt('demo-seed-only', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Sudbury Robotics Club","role":"org"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '${DONOR_ID}',
    'authenticated',
    'authenticated',
    'donor@example.com',
    extensions.crypt('demo-seed-only', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Demo Donor","role":"donor"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '${HARVESTER_ID}',
    'authenticated',
    'authenticated',
    'harvester@example.com',
    extensions.crypt('demo-seed-only', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Demo Harvester","role":"harvester"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    ''
  )
on conflict (id) do nothing;

insert into auth.identities (
  id,
  user_id,
  identity_data,
  provider,
  provider_id,
  last_sign_in_at,
  created_at,
  updated_at
)
values
  (
    '${ORG_ID}',
    '${ORG_ID}',
    jsonb_build_object('sub', '${ORG_ID}', 'email', 'robotics@example.edu'),
    'email',
    '${ORG_ID}',
    now(),
    now(),
    now()
  ),
  (
    '${DONOR_ID}',
    '${DONOR_ID}',
    jsonb_build_object('sub', '${DONOR_ID}', 'email', 'donor@example.com'),
    'email',
    '${DONOR_ID}',
    now(),
    now(),
    now()
  ),
  (
    '${HARVESTER_ID}',
    '${HARVESTER_ID}',
    jsonb_build_object('sub', '${HARVESTER_ID}', 'email', 'harvester@example.com'),
    'email',
    '${HARVESTER_ID}',
    now(),
    now(),
    now()
  )
on conflict do nothing;

insert into public.profiles (id, display_name, role)
values
  ('${ORG_ID}', 'Sudbury Robotics Club', 'org'),
  ('${DONOR_ID}', 'Demo Donor', 'donor'),
  ('${HARVESTER_ID}', 'Demo Harvester', 'harvester')
on conflict (id) do update
set
  display_name = excluded.display_name,
  role = excluded.role;

-- ---------------------------------------------------------------------------
-- Wishlists (Sudbury Robotics + makerspace + repair cafe)
-- ---------------------------------------------------------------------------
insert into public.wishlists (
  id, org_name, part_query, embedding, pickup_location, radius_m, owner_id, push_enabled
)
values
  (
    '${WL_SUDBURY}',
    'Sudbury Robotics Club',
    'NEMA stepper motors and 12V PSU for FRC robot',
    ${v('wishlist_sudbury')},
    extensions.st_setsrid(extensions.st_makepoint(-80.9700, 46.4660), 4326)::extensions.geography,
    25000,
    '${ORG_ID}',
    false
  ),
  (
    '${WL_MAKER}',
    'Nickel City Makerspace',
    'Arduino / Pi sensors and salvage PCBs',
    ${v('wishlist_makerspace')},
    extensions.st_setsrid(extensions.st_makepoint(-80.9910, 46.4925), 4326)::extensions.geography,
    30000,
    '${ORG_ID}',
    false
  ),
  (
    '${WL_REPAIR}',
    'Downtown Sudbury Repair Cafe',
    'Laptop displays and batteries for community repair',
    ${v('wishlist_repair')},
    extensions.st_setsrid(extensions.st_makepoint(-80.9850, 46.5050), 4326)::extensions.geography,
    20000,
    '${ORG_ID}',
    false
  )
on conflict (id) do update
set
  org_name = excluded.org_name,
  part_query = excluded.part_query,
  embedding = excluded.embedding,
  pickup_location = excluded.pickup_location,
  radius_m = excluded.radius_m,
  owner_id = excluded.owner_id,
  push_enabled = excluded.push_enabled;

-- ---------------------------------------------------------------------------
-- Devices: safe Wi-Fi router + microwave HIGH_VOLTAGE_LOCKOUT
-- ---------------------------------------------------------------------------
insert into public.devices (
  id, donor_id, brand, model, hazard_tier, status, weight_kg, value_usd,
  teardown_steps, location, scan_payload
)
values
  (
    '${DEV_ROUTER}',
    '${DONOR_ID}',
    'TP-Link',
    'Archer A7',
    'SAFE_LOW_VOLTAGE',
    'AVAILABLE',
    0.65,
    18.0,
    '[
      "Unplug power and Ethernet.",
      "Remove four base screws.",
      "Lift the bottom cover.",
      "Disconnect antenna connectors.",
      "Lift the main PCB.",
      "Bag antennas and wall-wart PSU separately."
    ]'::jsonb,
    extensions.st_setsrid(extensions.st_makepoint(-80.9460, 46.5220), 4326)::extensions.geography,
    '{
      "brand":"TP-Link",
      "model":"Archer A7",
      "open_chassis_components":["PCB","antennas","wall-wart PSU"],
      "has_persistent_storage":true,
      "estimated_weight_kg":0.65,
      "salvageable_parts":[
        {"kind":"PCB","label":"Wi-Fi router main PCB board","salvage_probability":0.85,"estimated_value_usd":8},
        {"kind":"PSU","label":"12V wall wart PSU power supply","salvage_probability":0.9,"estimated_value_usd":6},
        {"kind":"OTHER","label":"Wi-Fi antenna RF OTHER","salvage_probability":0.7,"estimated_value_usd":4}
      ],
      "hazard_tier":"SAFE_LOW_VOLTAGE",
      "teardown_steps":[
        "Unplug power and Ethernet.",
        "Remove four base screws.",
        "Lift the bottom cover.",
        "Disconnect antenna connectors.",
        "Lift the main PCB.",
        "Bag antennas and wall-wart PSU separately."
      ],
      "ifixit_guide_url":null,
      "estimated_total_value_usd":18
    }'::jsonb
  ),
  (
    '${DEV_MICRO}',
    '${DONOR_ID}',
    'Generic',
    'Countertop Microwave 900W',
    'HIGH_VOLTAGE_LOCKOUT',
    'AVAILABLE',
    12.5,
    0,
    '[]'::jsonb,
    extensions.st_setsrid(extensions.st_makepoint(-80.9880, 46.5040), 4326)::extensions.geography,
    '{
      "brand":"Generic",
      "model":"Countertop Microwave 900W",
      "open_chassis_components":["magnetron","HV capacitor","control board"],
      "has_persistent_storage":false,
      "estimated_weight_kg":12.5,
      "salvageable_parts":[],
      "hazard_tier":"HIGH_VOLTAGE_LOCKOUT",
      "teardown_steps":[],
      "ifixit_guide_url":null,
      "estimated_total_value_usd":0
    }'::jsonb
  )
on conflict (id) do update
set
  donor_id = excluded.donor_id,
  brand = excluded.brand,
  model = excluded.model,
  hazard_tier = excluded.hazard_tier,
  status = excluded.status,
  weight_kg = excluded.weight_kg,
  value_usd = excluded.value_usd,
  teardown_steps = excluded.teardown_steps,
  location = excluded.location,
  scan_payload = excluded.scan_payload;

delete from public.inferred_parts where device_id in ('${DEV_ROUTER}', '${DEV_MICRO}');

insert into public.inferred_parts (
  device_id, kind, label, salvage_probability, estimated_value_usd, embedding
)
values
  (
    '${DEV_ROUTER}',
    'PCB',
    'Wi-Fi router main PCB board',
    0.85,
    8,
    ${v('part_router_pcb')}
  ),
  (
    '${DEV_ROUTER}',
    'PSU',
    '12V wall wart PSU power supply',
    0.9,
    6,
    ${v('part_router_psu')}
  ),
  (
    '${DEV_ROUTER}',
    'OTHER',
    'Wi-Fi antenna RF OTHER',
    0.7,
    4,
    ${v('part_router_antenna')}
  ),
  (
    '${DEV_MICRO}',
    'PCB',
    'microwave control board PCB low similarity',
    0.2,
    0,
    ${v('part_microwave_pcb')}
  );

-- ---------------------------------------------------------------------------
-- Certified e-waste / hazardous disposal centers (Greater Sudbury)
-- ---------------------------------------------------------------------------
delete from public.ewaste_depots
where name in (
  'UW Waste Management Depot',
  'Region of Waterloo Household Hazardous Waste',
  'Recycling Centre Waterloo',
  'Goodwill Electronics Drop-off Kitchener',
  'Cambridge Household Hazardous Waste',
  'Ryse Solutions Waterloo',
  'Greater Sudbury Household Hazardous Waste Depot',
  'Sudbury Landfill and Waste Diversion Site',
  'Greater Sudbury Recycling Centre',
  'AIM Recycling Sudbury South',
  'Hanmer Landfill and Waste Diversion Site',
  'Walden Small Vehicle Transfer Site'
);

insert into public.ewaste_depots (name, address, location, certified)
values
  (
    'Greater Sudbury Household Hazardous Waste Depot',
    '1853 Frobisher St, Greater Sudbury, ON',
    extensions.st_setsrid(extensions.st_makepoint(-80.9311, 46.5065), 4326)::extensions.geography,
    true
  ),
  (
    'Sudbury Landfill and Waste Diversion Site',
    '2870 Kingsway, Sudbury, ON',
    extensions.st_setsrid(extensions.st_makepoint(-80.8990, 46.4975), 4326)::extensions.geography,
    true
  ),
  (
    'Greater Sudbury Recycling Centre',
    '1825 Frobisher St, Greater Sudbury, ON',
    extensions.st_setsrid(extensions.st_makepoint(-80.9316, 46.5066), 4326)::extensions.geography,
    true
  ),
  (
    'AIM Recycling Sudbury South',
    '1273 Kelly Lake Rd, Greater Sudbury, ON',
    extensions.st_setsrid(extensions.st_makepoint(-81.0343, 46.4636), 4326)::extensions.geography,
    true
  ),
  (
    'Hanmer Landfill and Waste Diversion Site',
    '900 Northern Rd, Hanmer, ON',
    extensions.st_setsrid(extensions.st_makepoint(-80.9400, 46.6520), 4326)::extensions.geography,
    true
  ),
  (
    'Walden Small Vehicle Transfer Site',
    '120 McCharles Lake Rd, Lively, ON',
    extensions.st_setsrid(extensions.st_makepoint(-81.1500, 46.4300), 4326)::extensions.geography,
    true
  );

-- Reminder: Sudbury Robotics owner must Enable Push in the PWA before the matching demo fires Web Push.
-- After regenerating embeddings, re-apply the Sudbury enrichment block from supabase/seed.sql
-- (5 devices/user, 1 lockout each, neighborhood pins) if this generator only emits the base seed.
`;
}

await main();
