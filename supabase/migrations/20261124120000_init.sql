-- SalvageLens Phase 2 schema
-- EMBEDDING_DIMS = 768 (Gemini text-embedding-004; packages/shared EMBEDDING_DIMS)

-- ---------------------------------------------------------------------------
-- Extensions (schema-qualified when newly created)
-- Hosted projects may already have vector/postgis in `extensions`.
-- ---------------------------------------------------------------------------
create schema if not exists extensions;

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'vector') then
    create extension vector with schema extensions;
  end if;
  if not exists (select 1 from pg_extension where extname = 'postgis') then
    create extension postgis with schema extensions;
  end if;
  if not exists (select 1 from pg_extension where extname = 'pgcrypto') then
    create extension pgcrypto with schema extensions;
  end if;
end $$;

grant usage on schema extensions to postgres, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.hazard_tier as enum (
    'HIGH_VOLTAGE_LOCKOUT',
    'BATTERY_CAUTION',
    'SAFE_LOW_VOLTAGE'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.device_status as enum (
    'AVAILABLE',
    'CLAIMED',
    'HANDED_OFF',
    'DROPOFF_ROUTED'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.claim_status as enum (
    'ACTIVE',
    'COMPLETED',
    'EXPIRED',
    'CANCELLED'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.salvage_part_kind as enum (
    'MOTOR',
    'BATTERY',
    'DISPLAY',
    'PSU',
    'SENSOR',
    'PCB',
    'OTHER'
  );
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  role text not null default 'harvester'
    check (role in ('donor', 'harvester', 'org')),
  created_at timestamptz not null default now()
);

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  donor_id uuid not null references public.profiles (id) on delete restrict,
  brand text not null,
  model text not null,
  hazard_tier public.hazard_tier not null,
  status public.device_status not null default 'AVAILABLE',
  weight_kg numeric not null default 0 check (weight_kg >= 0),
  value_usd numeric not null default 0 check (value_usd >= 0),
  teardown_steps jsonb not null default '[]'::jsonb,
  location extensions.geography(Point, 4326),
  scan_payload jsonb,
  created_at timestamptz not null default now(),
  constraint devices_lockout_teardown_empty check (
    hazard_tier <> 'HIGH_VOLTAGE_LOCKOUT'::public.hazard_tier
    or teardown_steps = '[]'::jsonb
  )
);

create table if not exists public.inferred_parts (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices (id) on delete cascade,
  kind public.salvage_part_kind not null,
  label text not null,
  salvage_probability numeric not null check (salvage_probability >= 0 and salvage_probability <= 1),
  estimated_value_usd numeric not null default 0 check (estimated_value_usd >= 0),
  embedding extensions.vector(768) not null
);

create table if not exists public.wishlists (
  id uuid primary key default gen_random_uuid(),
  org_name text not null,
  part_query text not null,
  embedding extensions.vector(768) not null,
  pickup_location extensions.geography(Point, 4326) not null,
  radius_m integer not null check (radius_m > 0),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  push_enabled boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.claims (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices (id) on delete cascade,
  claimer_id uuid not null references public.profiles (id) on delete cascade,
  handoff_pin_hash text not null,
  status public.claim_status not null default 'ACTIVE',
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create unique index if not exists claims_one_active_per_device
  on public.claims (device_id)
  where status = 'ACTIVE'::public.claim_status;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.impact_events (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices (id) on delete cascade,
  claim_id uuid references public.claims (id) on delete set null,
  kg_diverted numeric not null default 0 check (kg_diverted >= 0),
  value_saved_usd numeric not null default 0 check (value_saved_usd >= 0),
  org_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.ewaste_depots (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null,
  location extensions.geography(Point, 4326) not null,
  certified boolean not null default true
);

-- ---------------------------------------------------------------------------
-- Indexes (HNSW + GIST)
-- ---------------------------------------------------------------------------
create index if not exists inferred_parts_embedding_hnsw
  on public.inferred_parts
  using hnsw (embedding extensions.vector_cosine_ops);

create index if not exists wishlists_embedding_hnsw
  on public.wishlists
  using hnsw (embedding extensions.vector_cosine_ops);

create index if not exists devices_location_gix
  on public.devices
  using gist (location);

create index if not exists wishlists_pickup_gix
  on public.wishlists
  using gist (pickup_location);

create index if not exists ewaste_depots_location_gix
  on public.ewaste_depots
  using gist (location);

create index if not exists devices_status_idx on public.devices (status);
create index if not exists inferred_parts_device_id_idx on public.inferred_parts (device_id);
create index if not exists wishlists_owner_id_idx on public.wishlists (owner_id);
create index if not exists claims_claimer_id_idx on public.claims (claimer_id);
create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------------------
-- Profile bootstrap on auth.users insert
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'role', 'harvester')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RPC: match_device_to_wishlists
-- ---------------------------------------------------------------------------
create or replace function public.match_device_to_wishlists(
  p_device_id uuid,
  p_similarity_threshold double precision default 0.72
)
returns table (
  wishlist_id uuid,
  org_name text,
  similarity double precision,
  part_label text,
  owner_id uuid
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    w.id as wishlist_id,
    w.org_name,
    (1 - (ip.embedding <=> w.embedding))::double precision as similarity,
    ip.label as part_label,
    w.owner_id
  from public.devices d
  join public.inferred_parts ip on ip.device_id = d.id
  join public.wishlists w
    on d.location is not null
   and w.pickup_location is not null
   and (1 - (ip.embedding <=> w.embedding)) >= p_similarity_threshold
   and extensions.st_dwithin(d.location, w.pickup_location, w.radius_m)
  where d.id = p_device_id
  order by similarity desc;
$$;

revoke all on function public.match_device_to_wishlists(uuid, double precision) from public;
grant execute on function public.match_device_to_wishlists(uuid, double precision) to service_role;

-- ---------------------------------------------------------------------------
-- RPC: create_claim (row-locked; returns plaintext PIN once)
-- ---------------------------------------------------------------------------
create or replace function public.create_claim(p_device_id uuid)
returns table (
  claim_id uuid,
  handoff_pin text,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_status public.device_status;
  v_pin text;
  v_claim_id uuid;
  v_expires timestamptz;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_uid) then
    raise exception 'profile required';
  end if;

  select d.status into v_status
  from public.devices d
  where d.id = p_device_id
  for update;

  if not found then
    raise exception 'device not found';
  end if;

  if v_status is distinct from 'AVAILABLE'::public.device_status then
    raise exception 'device not available';
  end if;

  if exists (
    select 1
    from public.claims c
    where c.device_id = p_device_id
      and c.status = 'ACTIVE'::public.claim_status
  ) then
    raise exception 'device already has an active claim';
  end if;

  v_pin := lpad((floor(random() * 10000))::int::text, 4, '0');
  v_expires := now() + interval '24 hours';
  v_claim_id := gen_random_uuid();

  insert into public.claims (
    id,
    device_id,
    claimer_id,
    handoff_pin_hash,
    status,
    expires_at
  ) values (
    v_claim_id,
    p_device_id,
    v_uid,
    extensions.crypt(v_pin, extensions.gen_salt('bf')),
    'ACTIVE'::public.claim_status,
    v_expires
  );

  update public.devices
  set status = 'CLAIMED'::public.device_status
  where id = p_device_id;

  return query select v_claim_id, v_pin, v_expires;
end;
$$;

revoke all on function public.create_claim(uuid) from public;
grant execute on function public.create_claim(uuid) to authenticated;
grant execute on function public.create_claim(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.devices enable row level security;
alter table public.inferred_parts enable row level security;
alter table public.wishlists enable row level security;
alter table public.claims enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.impact_events enable row level security;
alter table public.ewaste_depots enable row level security;

-- profiles
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles for select to authenticated
  using (id = auth.uid());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- devices: intentional harvester map read of AVAILABLE/CLAIMED
drop policy if exists devices_select_map on public.devices;
create policy devices_select_map
  on public.devices for select to authenticated
  using (status in (
    'AVAILABLE'::public.device_status,
    'CLAIMED'::public.device_status
  ));

drop policy if exists devices_insert_as_donor on public.devices;
create policy devices_insert_as_donor
  on public.devices for insert to authenticated
  with check (donor_id = auth.uid());

-- status changes via RPCs / service role only (no update/delete policies for authenticated)

-- inferred_parts: readable when parent device is map-visible
drop policy if exists inferred_parts_select_via_device on public.inferred_parts;
create policy inferred_parts_select_via_device
  on public.inferred_parts for select to authenticated
  using (
    exists (
      select 1
      from public.devices d
      where d.id = inferred_parts.device_id
        and d.status in (
          'AVAILABLE'::public.device_status,
          'CLAIMED'::public.device_status
        )
    )
  );

-- wishlists: owners manage own rows; matching uses service role
drop policy if exists wishlists_select_own on public.wishlists;
create policy wishlists_select_own
  on public.wishlists for select to authenticated
  using (owner_id = auth.uid());

drop policy if exists wishlists_insert_own on public.wishlists;
create policy wishlists_insert_own
  on public.wishlists for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists wishlists_update_own on public.wishlists;
create policy wishlists_update_own
  on public.wishlists for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists wishlists_delete_own on public.wishlists;
create policy wishlists_delete_own
  on public.wishlists for delete to authenticated
  using (owner_id = auth.uid());

-- claims: claimer reads own; create only via create_claim RPC
drop policy if exists claims_select_own on public.claims;
create policy claims_select_own
  on public.claims for select to authenticated
  using (claimer_id = auth.uid());

-- push_subscriptions: user CRUD own rows
drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
create policy push_subscriptions_select_own
  on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid());

drop policy if exists push_subscriptions_insert_own on public.push_subscriptions;
create policy push_subscriptions_insert_own
  on public.push_subscriptions for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists push_subscriptions_update_own on public.push_subscriptions;
create policy push_subscriptions_update_own
  on public.push_subscriptions for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists push_subscriptions_delete_own on public.push_subscriptions;
create policy push_subscriptions_delete_own
  on public.push_subscriptions for delete to authenticated
  using (user_id = auth.uid());

-- impact_events: authenticated read for leaderboard
drop policy if exists impact_events_select_authenticated on public.impact_events;
create policy impact_events_select_authenticated
  on public.impact_events for select to authenticated
  using (true);

-- ewaste_depots: authenticated read (lockout routing)
drop policy if exists ewaste_depots_select_authenticated on public.ewaste_depots;
create policy ewaste_depots_select_authenticated
  on public.ewaste_depots for select to authenticated
  using (true);

-- ---------------------------------------------------------------------------
-- Realtime: replicate public.devices (and claims)
-- NOTE: Dashboard → Database → Publications → supabase_realtime may also
-- toggle this. Idempotent add for hosted db push.
-- ---------------------------------------------------------------------------
alter table public.devices replica identity full;
alter table public.claims replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'devices'
  ) then
    alter publication supabase_realtime add table public.devices;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'claims'
  ) then
    alter publication supabase_realtime add table public.claims;
  end if;
exception
  when undefined_object then
    raise notice 'supabase_realtime publication missing; enable Realtime for public.devices in Dashboard';
end $$;

-- ---------------------------------------------------------------------------
-- Storage: private scan-frames bucket; path {user_id}/{device_id}/{n}.jpg
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'scan-frames',
  'scan-frames',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists scan_frames_select_own on storage.objects;
create policy scan_frames_select_own
  on storage.objects for select to authenticated
  using (
    bucket_id = 'scan-frames'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists scan_frames_insert_own on storage.objects;
create policy scan_frames_insert_own
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'scan-frames'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists scan_frames_update_own on storage.objects;
create policy scan_frames_update_own
  on storage.objects for update to authenticated
  using (
    bucket_id = 'scan-frames'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'scan-frames'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists scan_frames_delete_own on storage.objects;
create policy scan_frames_delete_own
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'scan-frames'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
