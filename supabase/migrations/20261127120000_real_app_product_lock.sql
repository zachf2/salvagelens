-- SalvageLens real-app product lock
-- Catalog excludes HIGH_VOLTAGE_LOCKOUT; owners keep lockouts in inventory.
-- Adds image_url, owner-readable profiles, withdraw/depot-route RPCs, claim lockout guard.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.devices
  add column if not exists image_url text;

comment on column public.devices.image_url is
  'Public image URL or Storage public URL for device thumbnail.';

-- ---------------------------------------------------------------------------
-- Profiles: authenticated users can read display names (owner shown on devices)
-- ---------------------------------------------------------------------------
drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_select_authenticated on public.profiles;
create policy profiles_select_authenticated
  on public.profiles for select to authenticated
  using (true);

-- ---------------------------------------------------------------------------
-- Devices RLS: public catalog = non-lockout AVAILABLE/CLAIMED;
-- donor sees own (incl. lockouts + DROPOFF_ROUTED); active claimer sees claimed.
-- HANDED_OFF stays off live feeds (no select match).
-- ---------------------------------------------------------------------------
drop policy if exists devices_select_map on public.devices;
drop policy if exists devices_select_visible on public.devices;
create policy devices_select_visible
  on public.devices for select to authenticated
  using (
    (
      status in (
        'AVAILABLE'::public.device_status,
        'CLAIMED'::public.device_status
      )
      and hazard_tier <> 'HIGH_VOLTAGE_LOCKOUT'::public.hazard_tier
    )
    or donor_id = auth.uid()
    or exists (
      select 1
      from public.claims c
      where c.device_id = devices.id
        and c.claimer_id = auth.uid()
        and c.status = 'ACTIVE'::public.claim_status
    )
  );

-- inferred_parts follow parent device visibility
drop policy if exists inferred_parts_select_via_device on public.inferred_parts;
create policy inferred_parts_select_via_device
  on public.inferred_parts for select to authenticated
  using (
    exists (
      select 1
      from public.devices d
      where d.id = inferred_parts.device_id
        and (
          (
            d.status in (
              'AVAILABLE'::public.device_status,
              'CLAIMED'::public.device_status
            )
            and d.hazard_tier <> 'HIGH_VOLTAGE_LOCKOUT'::public.hazard_tier
          )
          or d.donor_id = auth.uid()
          or exists (
            select 1
            from public.claims c
            where c.device_id = d.id
              and c.claimer_id = auth.uid()
              and c.status = 'ACTIVE'::public.claim_status
          )
        )
    )
  );

-- ---------------------------------------------------------------------------
-- create_claim: reject HIGH_VOLTAGE_LOCKOUT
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
  v_hazard public.hazard_tier;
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

  select d.status, d.hazard_tier into v_status, v_hazard
  from public.devices d
  where d.id = p_device_id
  for update;

  if not found then
    raise exception 'device not found';
  end if;

  if v_hazard = 'HIGH_VOLTAGE_LOCKOUT'::public.hazard_tier then
    raise exception 'lockout devices cannot be claimed';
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
-- withdraw_device: donor removes AVAILABLE device before claim
-- ---------------------------------------------------------------------------
create or replace function public.withdraw_device(p_device_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_donor uuid;
  v_status public.device_status;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select d.donor_id, d.status into v_donor, v_status
  from public.devices d
  where d.id = p_device_id
  for update;

  if not found then
    raise exception 'device not found';
  end if;

  if v_donor is distinct from v_uid then
    raise exception 'not device owner';
  end if;

  if v_status is distinct from 'AVAILABLE'::public.device_status then
    raise exception 'device cannot be withdrawn';
  end if;

  delete from public.devices where id = p_device_id;
  return true;
end;
$$;

revoke all on function public.withdraw_device(uuid) from public;
grant execute on function public.withdraw_device(uuid) to authenticated;
grant execute on function public.withdraw_device(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- route_device_to_depot: owner marks lockout DROPOFF_ROUTED
-- ---------------------------------------------------------------------------
create or replace function public.route_device_to_depot(p_device_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_donor uuid;
  v_hazard public.hazard_tier;
  v_status public.device_status;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select d.donor_id, d.hazard_tier, d.status into v_donor, v_hazard, v_status
  from public.devices d
  where d.id = p_device_id
  for update;

  if not found then
    raise exception 'device not found';
  end if;

  if v_donor is distinct from v_uid then
    raise exception 'not device owner';
  end if;

  if v_hazard is distinct from 'HIGH_VOLTAGE_LOCKOUT'::public.hazard_tier then
    raise exception 'only lockout devices use depot routing';
  end if;

  if v_status not in (
    'AVAILABLE'::public.device_status,
    'DROPOFF_ROUTED'::public.device_status
  ) then
    raise exception 'device cannot be routed';
  end if;

  update public.devices
  set status = 'DROPOFF_ROUTED'::public.device_status
  where id = p_device_id;

  return true;
end;
$$;

revoke all on function public.route_device_to_depot(uuid) from public;
grant execute on function public.route_device_to_depot(uuid) to authenticated;
grant execute on function public.route_device_to_depot(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- complete_depot_dropoff: owner archives routed lockout (HANDED_OFF)
-- ---------------------------------------------------------------------------
create or replace function public.complete_depot_dropoff(p_device_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_donor uuid;
  v_status public.device_status;
  v_weight numeric;
  v_value numeric;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select d.donor_id, d.status, d.weight_kg, d.value_usd
    into v_donor, v_status, v_weight, v_value
  from public.devices d
  where d.id = p_device_id
  for update;

  if not found then
    raise exception 'device not found';
  end if;

  if v_donor is distinct from v_uid then
    raise exception 'not device owner';
  end if;

  if v_status is distinct from 'DROPOFF_ROUTED'::public.device_status then
    raise exception 'device is not depot-routed';
  end if;

  update public.devices
  set status = 'HANDED_OFF'::public.device_status
  where id = p_device_id;

  insert into public.impact_events (device_id, claim_id, kg_diverted, value_saved_usd, org_name)
  values (p_device_id, null, coalesce(v_weight, 0), coalesce(v_value, 0), 'Certified depot');

  return true;
end;
$$;

revoke all on function public.complete_depot_dropoff(uuid) from public;
grant execute on function public.complete_depot_dropoff(uuid) to authenticated;
grant execute on function public.complete_depot_dropoff(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Storage: public device-images bucket for catalog/inventory thumbnails
-- Path convention: {user_id}/{device_id}.jpg
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'device-images',
  'device-images',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists device_images_select_public on storage.objects;
create policy device_images_select_public
  on storage.objects for select to public
  using (bucket_id = 'device-images');

drop policy if exists device_images_insert_own on storage.objects;
create policy device_images_insert_own
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'device-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists device_images_update_own on storage.objects;
create policy device_images_update_own
  on storage.objects for update to authenticated
  using (
    bucket_id = 'device-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'device-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists device_images_delete_own on storage.objects;
create policy device_images_delete_own
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'device-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
