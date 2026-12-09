-- Code projects follow your account, so a project made on one device opens on the others.
create table public.code_projects (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  data jsonb,                                   -- the whole project (files, chats, history); null once deleted
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (data is null or octet_length(data::text) <= 8000000)
);
create index code_projects_user_updated on public.code_projects (user_id, updated_at);

alter table public.code_projects enable row level security;
create policy "own rows" on public.code_projects for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- The server stamps the time, so the pull cursor never depends on a device's clock.
create function public.code_projects_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger code_projects_touch before insert or update on public.code_projects
  for each row execute function public.code_projects_touch();

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.code_projects;
  end if;
end $$;

create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'profile', (select to_jsonb(p) - 'is_admin' from public.profiles p where p.id = (select auth.uid())),
    'settings', (select data from public.user_settings where user_id = (select auth.uid())),
    'chats', (select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from public.chats c where c.user_id = (select auth.uid())),
    'messages', (select coalesce(jsonb_agg(to_jsonb(m)), '[]'::jsonb) from public.messages m where m.user_id = (select auth.uid())),
    'connections', (select coalesce(jsonb_agg(to_jsonb(c) - 'key_secret_id'), '[]'::jsonb) from public.connections c where c.user_id = (select auth.uid())),
    'code_projects', (select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from public.code_projects c where c.user_id = (select auth.uid()) and c.deleted_at is null),
    'friends', (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb) from public.friendships f where (select auth.uid()) in (f.a, f.b) and (f.status <> 'blocked' or f.blocked_by = (select auth.uid()))),
    'direct_messages', (select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) from public.direct_messages d where (select auth.uid()) in (d.sender, d.recipient)),
    'shared_in_community', (select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from public.creations c where c.author = (select auth.uid()))
  );
$$;
