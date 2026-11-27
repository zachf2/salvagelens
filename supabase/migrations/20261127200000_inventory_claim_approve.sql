-- Inventory-first listing + claim approval before handoff
-- Scan → UNLISTED (inventory only); publish → AVAILABLE (catalog).
-- Claim → PENDING_APPROVAL; owner approve → ACTIVE + CLAIMED + PIN; reject → CANCELLED.

-- ---------------------------------------------------------------------------
-- Enums (PG15+: usable in the same transaction after ADD VALUE)
-- ---------------------------------------------------------------------------
alter type public.device_status add value if not exists 'UNLISTED';
alter type public.claim_status add value if not exists 'PENDING_APPROVAL';

-- ---------------------------------------------------------------------------
-- Defaults / columns
-- ---------------------------------------------------------------------------
alter table public.devices
  alter column status set default 'UNLISTED'::public.device_status;

-- PIN is generated only when the owner approves (PENDING has no hash yet)
alter table public.claims
  alter column handoff_pin_hash drop not null;

comment on column public.claims.handoff_pin_hash is
  'bcrypt of 4-digit handoff PIN; null while claim is PENDING_APPROVAL.';

-- One open request/claim per device (pending or active)
drop index if exists public.claims_one_active_per_device;
create unique index if not exists claims_one_open_per_device
  on public.claims (device_id)
  where status in (
    'PENDING_APPROVAL'::public.claim_status,
    'ACTIVE'::public.claim_status
  );

-- ---------------------------------------------------------------------------
-- Devices RLS: public catalog = non-lockout AVAILABLE/CLAIMED only.
-- UNLISTED visible only to donor (or claimer of an open claim).
-- ---------------------------------------------------------------------------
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
        and c.status in (
          'PENDING_APPROVAL'::public.claim_status,
          'ACTIVE'::public.claim_status
        )
    )
  );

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
              and c.status in (
                'PENDING_APPROVAL'::public.claim_status,
                'ACTIVE'::public.claim_status
              )
          )
        )
    )
  );

-- Claims: claimer sees own; device owner sees requests on their devices
drop policy if exists claims_select_own on public.claims;
drop policy if exists claims_select_claimer_or_owner on public.claims;
create policy claims_select_claimer_or_owner
  on public.claims for select to authenticated
  using (
    claimer_id = auth.uid()
    or exists (
      select 1
      from public.devices d
      where d.id = claims.device_id
        and d.donor_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- publish_device: owner lists UNLISTED non-lockout → AVAILABLE
-- ---------------------------------------------------------------------------
create or replace function public.publish_device(p_device_id uuid)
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

  update public.devices
  set status = 'AVAILABLE'::public.device_status
  where id = p_device_id;

  return true;
end;
$$;

revoke all on function public.publish_device(uuid) from public;
grant execute on function public.publish_device(uuid) to authenticated;
grant execute on function public.publish_device(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- create_claim: request only — PENDING_APPROVAL, device stays AVAILABLE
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
  v_donor uuid;
  v_status public.device_status;
  v_hazard public.hazard_tier;
  v_claim_id uuid;
  v_expires timestamptz;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_uid) then
    raise exception 'profile required';
  end if;

  select d.donor_id, d.status, d.hazard_tier
    into v_donor, v_status, v_hazard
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

  if v_donor = v_uid then
    raise exception 'cannot claim your own device';
  end if;

  if exists (
    select 1
    from public.claims c
    where c.device_id = p_device_id
      and c.status in (
        'PENDING_APPROVAL'::public.claim_status,
        'ACTIVE'::public.claim_status
      )
  ) then
    raise exception 'device already has an open claim';
  end if;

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
    null,
    'PENDING_APPROVAL'::public.claim_status,
    v_expires
  );

  -- Device stays AVAILABLE until the owner approves.
  return query select v_claim_id, null::text, v_expires;
end;
$$;

revoke all on function public.create_claim(uuid) from public;
grant execute on function public.create_claim(uuid) to authenticated;
grant execute on function public.create_claim(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- approve_claim: owner accepts → ACTIVE + CLAIMED + handoff PIN
-- ---------------------------------------------------------------------------
create or replace function public.approve_claim(p_claim_id uuid)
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
  v_device_id uuid;
  v_donor uuid;
  v_status public.claim_status;
  v_device_status public.device_status;
  v_pin text;
  v_expires timestamptz;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select c.device_id, c.status, c.expires_at, d.donor_id, d.status
    into v_device_id, v_status, v_expires, v_donor, v_device_status
  from public.claims c
  join public.devices d on d.id = c.device_id
  where c.id = p_claim_id
  for update of c, d;

  if not found then
    raise exception 'claim not found';
  end if;

  if v_donor is distinct from v_uid then
    raise exception 'not device owner';
  end if;

  if v_status is distinct from 'PENDING_APPROVAL'::public.claim_status then
    raise exception 'claim is not pending approval';
  end if;

  if v_expires < now() then
    update public.claims
    set status = 'EXPIRED'::public.claim_status
    where id = p_claim_id;
    raise exception 'claim request expired';
  end if;

  if v_device_status is distinct from 'AVAILABLE'::public.device_status then
    raise exception 'device not available';
  end if;

  v_pin := lpad((floor(random() * 10000))::int::text, 4, '0');
  v_expires := now() + interval '24 hours';

  update public.claims
  set
    status = 'ACTIVE'::public.claim_status,
    handoff_pin_hash = extensions.crypt(v_pin, extensions.gen_salt('bf')),
    expires_at = v_expires
  where id = p_claim_id;

  update public.devices
  set status = 'CLAIMED'::public.device_status
  where id = v_device_id;

  return query select p_claim_id, v_pin, v_expires;
end;
$$;

revoke all on function public.approve_claim(uuid) from public;
grant execute on function public.approve_claim(uuid) to authenticated;
grant execute on function public.approve_claim(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- reject_claim: owner declines pending request
-- ---------------------------------------------------------------------------
create or replace function public.reject_claim(p_claim_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_donor uuid;
  v_status public.claim_status;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select c.status, d.donor_id
    into v_status, v_donor
  from public.claims c
  join public.devices d on d.id = c.device_id
  where c.id = p_claim_id
  for update of c;

  if not found then
    raise exception 'claim not found';
  end if;

  if v_donor is distinct from v_uid then
    raise exception 'not device owner';
  end if;

  if v_status is distinct from 'PENDING_APPROVAL'::public.claim_status then
    raise exception 'claim is not pending approval';
  end if;

  update public.claims
  set status = 'CANCELLED'::public.claim_status
  where id = p_claim_id;

  return true;
end;
$$;

revoke all on function public.reject_claim(uuid) from public;
grant execute on function public.reject_claim(uuid) to authenticated;
grant execute on function public.reject_claim(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- withdraw_device: UNLISTED or AVAILABLE (no open claim)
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

  if v_status not in (
    'UNLISTED'::public.device_status,
    'AVAILABLE'::public.device_status
  ) then
    raise exception 'device cannot be withdrawn';
  end if;

  if exists (
    select 1
    from public.claims c
    where c.device_id = p_device_id
      and c.status in (
        'PENDING_APPROVAL'::public.claim_status,
        'ACTIVE'::public.claim_status
      )
  ) then
    raise exception 'device has an open claim';
  end if;

  delete from public.devices where id = p_device_id;
  return true;
end;
$$;

revoke all on function public.withdraw_device(uuid) from public;
grant execute on function public.withdraw_device(uuid) to authenticated;
grant execute on function public.withdraw_device(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- route_device_to_depot: lockouts from UNLISTED (inventory) or already routed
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
    'UNLISTED'::public.device_status,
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
