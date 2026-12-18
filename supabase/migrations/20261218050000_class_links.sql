-- Class links: a teacher names a class and picks starter study kits, and gets one link for students. Students open it
-- with no account. The teacher sees only how many times it was opened, never who. Like other shared links, the
-- browser that made it keeps a secret token, and only that token reads the count or deletes the link. No IP.
create table if not exists public.shared_classes (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{16,32}$'),
  user_id uuid references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  kits text[] not null check (cardinality(kits) between 1 and 10),
  browser text check (browser is null or browser ~ '^[A-Za-z0-9_-]{16,40}$'),
  delete_hash text,
  opens integer not null default 0,
  created_at timestamptz not null default now()
);
-- No policies: everything goes through the functions below.
alter table public.shared_classes enable row level security;
create index if not exists shared_classes_browser_idx on public.shared_classes (browser, created_at) where browser is not null;
create index if not exists shared_classes_created_idx on public.shared_classes (created_at);

create or replace function public.share_class(p_class text, p_name text, p_kits text[], p_browser text, p_token text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if p_class !~ '^[A-Za-z0-9_-]{16,32}$' or p_browser !~ '^[A-Za-z0-9_-]{16,40}$' or char_length(coalesce(p_token, '')) not between 16 and 100 then
    raise exception 'bad share' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 80 or coalesce(cardinality(p_kits), 0) not between 1 and 10
     or exists (select 1 from unnest(p_kits) k where k !~ '^[a-z0-9-]{2,40}$') then
    raise exception 'bad class' using errcode = '22023';
  end if;
  if (select count(*) from public.shared_classes c where c.browser = p_browser and c.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'slow down' using errcode = 'P0001';
  end if;
  if auth.uid() is null and (select count(*) from public.shared_classes c where c.user_id is null and c.created_at > now() - interval '1 minute') >= 120 then
    raise exception 'busy' using errcode = 'P0001';
  end if;
  insert into public.shared_classes (id, user_id, name, kits, browser, delete_hash)
  values (p_class, auth.uid(), btrim(p_name), p_kits, p_browser, encode(sha256(convert_to(p_token, 'UTF8')), 'hex'));
  insert into public.events (name, user_id, surface, props) values ('share.created', auth.uid(), 'web', jsonb_build_object('kind', 'class'));
  return p_class;
end;
$$;
revoke all on function public.share_class(text, text, text[], text, text) from public;
grant execute on function public.share_class(text, text, text[], text, text) to anon, authenticated;

create or replace function public.get_shared_class(p_class text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', c.name, 'kits', to_jsonb(c.kits), 'created_at', c.created_at)
  from public.shared_classes c where c.id = p_class;
$$;
revoke all on function public.get_shared_class(text) from public;
grant execute on function public.get_shared_class(text) to anon, authenticated;

create or replace function public.unshare_class(p_class text, p_token text) returns boolean
language sql security definer set search_path = '' as $$
  with gone as (
    delete from public.shared_classes c
    where c.id = p_class and c.delete_hash is not null and c.delete_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    returning 1
  )
  select exists (select 1 from gone);
$$;
revoke all on function public.unshare_class(text, text) from public;
grant execute on function public.unshare_class(text, text) to anon, authenticated;

-- Opens and asks now count class links too.
create or replace function public.log_share_open(p_kind text, p_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare hit boolean := false;
begin
  if p_kind not in ('answer', 'kit', 'class') or coalesce(p_id, '') !~ '^[A-Za-z0-9_-]{16,32}$' then return; end if;
  if p_kind = 'answer' then
    update public.shared_chats set opens = opens + 1 where id = p_id returning true into hit;
  elsif p_kind = 'kit' then
    update public.shared_kits set opens = opens + 1 where id = p_id returning true into hit;
  else
    update public.shared_classes set opens = opens + 1 where id = p_id returning true into hit;
  end if;
  if hit then
    insert into public.events (name, user_id, surface, props) values ('share.opened', auth.uid(), 'web', jsonb_build_object('kind', p_kind));
  end if;
end;
$$;

create or replace function public.log_share_ask(p_kind text) returns void
language sql security definer set search_path = '' as $$
  insert into public.events (name, user_id, surface, props)
  select 'share.asked', auth.uid(), 'web', jsonb_build_object('kind', p_kind)
  where p_kind in ('answer', 'kit', 'class');
$$;

create or replace function public.share_opens(p_kind text, p_id text, p_token text) returns integer
language sql stable security definer set search_path = '' as $$
  select opens from public.shared_chats
  where p_kind = 'answer' and id = p_id and delete_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
  union all
  select opens from public.shared_kits
  where p_kind = 'kit' and id = p_id and delete_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
  union all
  select opens from public.shared_classes
  where p_kind = 'class' and id = p_id and delete_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
  limit 1;
$$;
