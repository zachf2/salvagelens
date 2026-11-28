-- Owner takes an AVAILABLE listing back to inventory (UNLISTED).
-- Open claims must be resolved first; the row is not deleted.

create or replace function public.unlist_device(p_device_id uuid)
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

  select d.donor_id, d.status
    into v_donor, v_status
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
    raise exception 'device is not listed';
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

  update public.devices
  set status = 'UNLISTED'::public.device_status
  where id = p_device_id;

  return true;
end;
$$;

revoke all on function public.unlist_device(uuid) from public;
grant execute on function public.unlist_device(uuid) to authenticated;
grant execute on function public.unlist_device(uuid) to service_role;

notify pgrst, 'reload schema';
