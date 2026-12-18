-- Study kits: a name and a set of instructions at a link that opens MoonlightC with the kit on. Signed in or not.
-- Like shared answers: the browser that made a link keeps a secret token, and only that token deletes it. The server
-- keeps a hash of the token, a random id for the browser (for the rate limit) and the kit's text. No IP.
create table if not exists public.shared_kits (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{16,32}$'),
  user_id uuid references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  about text not null default '' check (char_length(about) <= 200),
  instructions text not null check (char_length(instructions) between 1 and 8000),
  temperature real check (temperature is null or temperature between 0 and 2),
  browser text check (browser is null or browser ~ '^[A-Za-z0-9_-]{16,40}$'),
  delete_hash text,
  created_at timestamptz not null default now()
);
-- No policies: everything goes through the functions below.
alter table public.shared_kits enable row level security;
create index if not exists shared_kits_browser_idx on public.shared_kits (browser, created_at) where browser is not null;
create index if not exists shared_kits_created_idx on public.shared_kits (created_at);

create or replace function public.share_kit(p_kit text, p_name text, p_about text, p_instructions text, p_temperature real, p_browser text, p_token text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if p_kit !~ '^[A-Za-z0-9_-]{16,32}$' or p_browser !~ '^[A-Za-z0-9_-]{16,40}$' or char_length(coalesce(p_token, '')) not between 16 and 100 then
    raise exception 'bad share' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 60 or char_length(coalesce(p_about, '')) > 200
     or char_length(btrim(coalesce(p_instructions, ''))) not between 1 and 8000 or (p_temperature is not null and p_temperature not between 0 and 2) then
    raise exception 'too long' using errcode = '22001';
  end if;
  -- At most 20 kits an hour from one browser, and 120 a minute signed out across everyone.
  if (select count(*) from public.shared_kits k where k.browser = p_browser and k.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'slow down' using errcode = 'P0001';
  end if;
  if auth.uid() is null and (select count(*) from public.shared_kits k where k.user_id is null and k.created_at > now() - interval '1 minute') >= 120 then
    raise exception 'busy' using errcode = 'P0001';
  end if;
  insert into public.shared_kits (id, user_id, name, about, instructions, temperature, browser, delete_hash)
  values (p_kit, auth.uid(), btrim(p_name), coalesce(btrim(p_about), ''), btrim(p_instructions), p_temperature, p_browser, encode(sha256(convert_to(p_token, 'UTF8')), 'hex'));
  insert into public.events (name, user_id, surface, props) values ('share.created', auth.uid(), 'web', jsonb_build_object('kind', 'kit'));
  return p_kit;
end;
$$;
revoke all on function public.share_kit(text, text, text, text, real, text, text) from public;
grant execute on function public.share_kit(text, text, text, text, real, text, text) to anon, authenticated;

create or replace function public.get_shared_kit(p_kit text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', k.name, 'about', k.about, 'instructions', k.instructions, 'temperature', k.temperature, 'created_at', k.created_at)
  from public.shared_kits k where k.id = p_kit;
$$;
revoke all on function public.get_shared_kit(text) from public;
grant execute on function public.get_shared_kit(text) to anon, authenticated;

create or replace function public.unshare_kit(p_kit text, p_token text) returns boolean
language sql security definer set search_path = '' as $$
  with gone as (
    delete from public.shared_kits k
    where k.id = p_kit and k.delete_hash is not null and k.delete_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    returning 1
  )
  select exists (select 1 from gone);
$$;
revoke all on function public.unshare_kit(text, text) from public;
grant execute on function public.unshare_kit(text, text) to anon, authenticated;
