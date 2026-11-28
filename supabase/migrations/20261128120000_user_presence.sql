-- User presence for away-only Web Push.
-- Open clients heartbeat visible/hidden; Nest skips push while any client is present.

create table if not exists public.user_presence (
  user_id uuid not null references public.profiles (id) on delete cascade,
  client_id text not null,
  visible boolean not null default false,
  last_seen_at timestamptz not null default now(),
  primary key (user_id, client_id),
  constraint user_presence_client_id_len check (
    char_length(client_id) >= 1 and char_length(client_id) <= 128
  )
);

create index if not exists user_presence_last_seen_idx
  on public.user_presence (last_seen_at);

create index if not exists user_presence_user_visible_idx
  on public.user_presence (user_id, visible, last_seen_at desc);

alter table public.user_presence enable row level security;

drop policy if exists user_presence_select_own on public.user_presence;
create policy user_presence_select_own
  on public.user_presence for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists user_presence_insert_own on public.user_presence;
create policy user_presence_insert_own
  on public.user_presence for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists user_presence_update_own on public.user_presence;
create policy user_presence_update_own
  on public.user_presence for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists user_presence_delete_own on public.user_presence;
create policy user_presence_delete_own
  on public.user_presence for delete to authenticated
  using (auth.uid() = user_id);

-- Service role (Nest admin) bypasses RLS for presence reads on push send.
