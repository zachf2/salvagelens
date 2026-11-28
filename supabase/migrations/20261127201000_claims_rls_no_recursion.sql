-- claims_select_claimer_or_owner read devices, and devices_select_visible
-- reads claims. That pair recurses. Ownership is checked in a definer
-- function so the claims policy does not re-enter device row security.

create or replace function public.viewer_owns_device(p_device_id uuid)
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
      and d.donor_id = auth.uid()
  );
$$;

revoke all on function public.viewer_owns_device(uuid) from public;
grant execute on function public.viewer_owns_device(uuid) to authenticated;
grant execute on function public.viewer_owns_device(uuid) to service_role;

drop policy if exists claims_select_claimer_or_owner on public.claims;
create policy claims_select_claimer_or_owner
  on public.claims for select to authenticated
  using (
    claimer_id = auth.uid()
    or public.viewer_owns_device(device_id)
  );
