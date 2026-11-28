-- Public landing totals. Counts only; no device or owner rows.

create or replace function public.community_totals()
returns table (
  devices bigint,
  kg_diverted numeric,
  value_saved_usd numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.devices) as devices,
    coalesce((select sum(e.kg_diverted) from public.impact_events e), 0) as kg_diverted,
    coalesce((select sum(e.value_saved_usd) from public.impact_events e), 0) as value_saved_usd;
$$;

revoke all on function public.community_totals() from public;
grant execute on function public.community_totals() to anon;
grant execute on function public.community_totals() to authenticated;
grant execute on function public.community_totals() to service_role;

notify pgrst, 'reload schema';
