-- Leaderboard read for the web app. Claims stay private, so aggregation
-- runs as security definer and returns only totals.

create or replace function public.impact_leaderboard()
returns table (
  key text,
  kind text,
  kg_diverted numeric,
  value_saved_usd numeric
)
language sql
stable
security definer
set search_path = public
as $$
  with events as (
    select
      e.kg_diverted,
      e.value_saved_usd,
      e.org_name,
      c.claimer_id
    from public.impact_events e
    left join public.claims c on c.id = e.claim_id
  ),
  orgs as (
    select
      org_name as key,
      'org'::text as kind,
      sum(kg_diverted) as kg_diverted,
      sum(value_saved_usd) as value_saved_usd
    from events
    where org_name is not null and length(org_name) > 0
    group by org_name
  ),
  users as (
    select
      claimer_id::text as key,
      'user'::text as kind,
      sum(kg_diverted) as kg_diverted,
      sum(value_saved_usd) as value_saved_usd
    from events
    where claimer_id is not null
    group by claimer_id
  )
  select key, kind, kg_diverted, value_saved_usd from orgs
  union all
  select key, kind, kg_diverted, value_saved_usd from users
  order by kg_diverted desc;
$$;

revoke all on function public.impact_leaderboard() from public;
grant execute on function public.impact_leaderboard() to authenticated;
grant execute on function public.impact_leaderboard() to service_role;

notify pgrst, 'reload schema';
