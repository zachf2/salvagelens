-- Public landing previews. Safe subsets only; no lockouts / unlisted / coords.

create or replace function public.landing_catalog_preview(p_limit int default 6)
returns table (
  id uuid,
  brand text,
  model text,
  hazard_tier public.hazard_tier,
  weight_kg numeric,
  value_usd numeric,
  image_url text,
  owner_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    d.id,
    d.brand,
    d.model,
    d.hazard_tier,
    d.weight_kg,
    d.value_usd,
    d.image_url,
    coalesce(nullif(trim(p.display_name), ''), 'Community donor') as owner_name,
    d.created_at
  from public.devices d
  left join public.profiles p on p.id = d.donor_id
  where d.status = 'AVAILABLE'::public.device_status
    and d.hazard_tier <> 'HIGH_VOLTAGE_LOCKOUT'::public.hazard_tier
  order by d.created_at desc
  limit greatest(1, least(coalesce(p_limit, 6), 12));
$$;

revoke all on function public.landing_catalog_preview(int) from public;
grant execute on function public.landing_catalog_preview(int) to anon;
grant execute on function public.landing_catalog_preview(int) to authenticated;
grant execute on function public.landing_catalog_preview(int) to service_role;

create or replace function public.landing_depots()
returns table (
  id uuid,
  name text,
  address text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    d.id,
    d.name,
    d.address
  from public.ewaste_depots d
  where d.certified is true
  order by d.name;
$$;

revoke all on function public.landing_depots() from public;
grant execute on function public.landing_depots() to anon;
grant execute on function public.landing_depots() to authenticated;
grant execute on function public.landing_depots() to service_role;

notify pgrst, 'reload schema';
