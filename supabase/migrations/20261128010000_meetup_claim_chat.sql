-- Meetup pin on publish + hide-until-approved + claim chat
-- Publish requires lat/lng; public `location` may be fuzzed; exact in meetup_location.
-- claim_messages: owner + claimer only, from PENDING_APPROVAL onward.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.devices
  add column if not exists meetup_location extensions.geography(Point, 4326);

alter table public.devices
  add column if not exists meetup_label text;

alter table public.devices
  add column if not exists hide_meetup_until_approved boolean not null default true;

comment on column public.devices.meetup_location is
  'Exact handoff pin. Exposed only via get_device_meetup to owner / approved claimer.';
comment on column public.devices.meetup_label is
  'Optional human label for the meetup (e.g. street or landmark).';
comment on column public.devices.hide_meetup_until_approved is
  'When true, catalog `location` is fuzzed until an ACTIVE claim; exact via meetup_location.';

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.fuzz_meetup_point(p_lng double precision, p_lat double precision)
returns extensions.geography
language sql
immutable
as $$
  -- ~2km grid snap for public catalog pins
  select extensions.st_setsrid(
    extensions.st_makepoint(
      round(p_lng / 0.02) * 0.02,
      round(p_lat / 0.02) * 0.02
    ),
    4326
  )::extensions.geography;
$$;

create or replace function public.viewer_can_see_exact_meetup(p_device_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.devices d
    where d.id = p_device_id
      and (
        d.donor_id = auth.uid()
        or d.hide_meetup_until_approved = false
        or exists (
          select 1
          from public.claims c
          where c.device_id = d.id
            and c.claimer_id = auth.uid()
            and c.status = 'ACTIVE'::public.claim_status
        )
      )
  );
$$;

revoke all on function public.viewer_can_see_exact_meetup(uuid) from public;
grant execute on function public.viewer_can_see_exact_meetup(uuid) to authenticated;

create or replace function public.get_device_meetup(p_device_id uuid)
returns table (
  lat double precision,
  lng double precision,
  label text,
  exact boolean,
  hide_until_approved boolean
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_exact boolean;
  v_hide boolean;
  v_label text;
  v_meetup extensions.geography;
  v_public extensions.geography;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select
    d.hide_meetup_until_approved,
    d.meetup_label,
    d.meetup_location,
    d.location,
    public.viewer_can_see_exact_meetup(d.id)
  into v_hide, v_label, v_meetup, v_public, v_exact
  from public.devices d
  where d.id = p_device_id;

  if not found then
    raise exception 'device not found';
  end if;

  -- Row must already be visible via devices RLS; still gate exact coords.
  if v_exact and v_meetup is not null then
    return query
    select
      extensions.st_y(v_meetup::extensions.geometry),
      extensions.st_x(v_meetup::extensions.geometry),
      v_label,
      true,
      v_hide;
  elsif v_public is not null then
    return query
    select
      extensions.st_y(v_public::extensions.geometry),
      extensions.st_x(v_public::extensions.geometry),
      case when v_exact then v_label else null end,
      false,
      v_hide;
  else
    return query
    select null::double precision, null::double precision, null::text, false, v_hide;
  end if;
end;
$$;

revoke all on function public.get_device_meetup(uuid) from public;
grant execute on function public.get_device_meetup(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- publish_device: requires meetup pin
-- ---------------------------------------------------------------------------
create or replace function public.publish_device(
  p_device_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_label text default null,
  p_hide_until_approved boolean default true
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_donor uuid;
  v_hazard public.hazard_tier;
  v_status public.device_status;
  v_exact extensions.geography;
  v_public extensions.geography;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if p_lat is null or p_lng is null
     or p_lat < -90 or p_lat > 90
     or p_lng < -180 or p_lng > 180 then
    raise exception 'meetup pin required';
  end if;

  select d.donor_id, d.hazard_tier, d.status
    into v_donor, v_hazard, v_status
  from public.devices d
  where d.id = p_device_id
  for update;

  if not found then
    raise exception 'device not found';
  end if;

  if v_donor is distinct from v_uid then
    raise exception 'not device owner';
  end if;

  if v_hazard = 'HIGH_VOLTAGE_LOCKOUT'::public.hazard_tier then
    raise exception 'lockout devices cannot be listed in the catalog';
  end if;

  if v_status is distinct from 'UNLISTED'::public.device_status then
    raise exception 'device is not unlisted';
  end if;

  v_exact := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  if coalesce(p_hide_until_approved, true) then
    v_public := public.fuzz_meetup_point(p_lng, p_lat);
  else
    v_public := v_exact;
  end if;

  update public.devices
  set
    status = 'AVAILABLE'::public.device_status,
    meetup_location = v_exact,
    location = v_public,
    meetup_label = nullif(trim(coalesce(p_label, '')), ''),
    hide_meetup_until_approved = coalesce(p_hide_until_approved, true)
  where id = p_device_id;

  return true;
end;
$$;

-- Drop old 1-arg overload if present
drop function if exists public.publish_device(uuid);

revoke all on function public.publish_device(uuid, double precision, double precision, text, boolean) from public;
grant execute on function public.publish_device(uuid, double precision, double precision, text, boolean) to authenticated;
grant execute on function public.publish_device(uuid, double precision, double precision, text, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- approve_claim: when hide_meetup, keep catalog fuzzed; exact for claimer via RPC
-- (no location rewrite needed — meetup_location already exact)
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- claim_messages
-- ---------------------------------------------------------------------------
create table if not exists public.claim_messages (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.claims (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists claim_messages_claim_created_idx
  on public.claim_messages (claim_id, created_at);

alter table public.claim_messages enable row level security;

create or replace function public.viewer_is_claim_chat_participant(p_claim_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.claims c
    join public.devices d on d.id = c.device_id
    where c.id = p_claim_id
      and c.status in (
        'PENDING_APPROVAL'::public.claim_status,
        'ACTIVE'::public.claim_status,
        'COMPLETED'::public.claim_status
      )
      and (
        c.claimer_id = auth.uid()
        or d.donor_id = auth.uid()
      )
  );
$$;

revoke all on function public.viewer_is_claim_chat_participant(uuid) from public;
grant execute on function public.viewer_is_claim_chat_participant(uuid) to authenticated;

drop policy if exists claim_messages_select_participants on public.claim_messages;
create policy claim_messages_select_participants
  on public.claim_messages for select to authenticated
  using (public.viewer_is_claim_chat_participant(claim_id));

-- Inserts go through send_claim_message RPC (censorship); no direct insert policy.

create or replace function public.send_claim_message(p_claim_id uuid, p_body text)
returns public.claim_messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_status public.claim_status;
  v_body text := trim(coalesce(p_body, ''));
  v_row public.claim_messages;
  v_recent int;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if v_body = '' then
    raise exception 'message empty';
  end if;

  if char_length(v_body) > 1000 then
    raise exception 'message too long';
  end if;

  -- Basic word-list censorship (v1)
  if v_body ~* '(fuck|shit|bitch|asshole|cunt|nigger|faggot|retard|kill yourself|kys)' then
    raise exception 'message blocked';
  end if;

  if not public.viewer_is_claim_chat_participant(p_claim_id) then
    raise exception 'not a chat participant';
  end if;

  select c.status into v_status
  from public.claims c
  where c.id = p_claim_id;

  if v_status not in (
    'PENDING_APPROVAL'::public.claim_status,
    'ACTIVE'::public.claim_status
  ) then
    raise exception 'chat closed for this claim';
  end if;

  -- Spam: same body within 30s, or >8 messages in 60s
  select count(*) into v_recent
  from public.claim_messages m
  where m.claim_id = p_claim_id
    and m.sender_id = v_uid
    and m.created_at > now() - interval '60 seconds';

  if v_recent >= 8 then
    raise exception 'slow down';
  end if;

  if exists (
    select 1
    from public.claim_messages m
    where m.claim_id = p_claim_id
      and m.sender_id = v_uid
      and m.body = v_body
      and m.created_at > now() - interval '30 seconds'
  ) then
    raise exception 'repeated message';
  end if;

  insert into public.claim_messages (claim_id, sender_id, body)
  values (p_claim_id, v_uid, v_body)
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.send_claim_message(uuid, text) from public;
grant execute on function public.send_claim_message(uuid, text) to authenticated;
grant execute on function public.send_claim_message(uuid, text) to service_role;

-- Realtime for chat
do $$
begin
  begin
    alter publication supabase_realtime add table public.claim_messages;
  exception when duplicate_object then
    null;
  end;
end $$;

notify pgrst, 'reload schema';
