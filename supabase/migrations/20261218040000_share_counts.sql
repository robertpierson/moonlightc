-- Counts for the growth loop, all anonymous: how many people opened a shared link, asked their own question from it,
-- and sent their first message. Each shared link also keeps its own open count, which only the browser holding its
-- token (the one that made it) can read. Nothing about the visitor is stored: no IP, no id, no text.
alter table public.shared_chats add column if not exists opens integer not null default 0;
alter table public.shared_kits add column if not exists opens integer not null default 0;

-- Someone opened a shared answer, showdown or kit. The browser sends this once per link.
create function public.log_share_open(p_kind text, p_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare hit boolean := false;
begin
  if p_kind not in ('answer', 'kit') or coalesce(p_id, '') !~ '^[A-Za-z0-9_-]{16,32}$' then return; end if;
  if p_kind = 'answer' then
    update public.shared_chats set opens = opens + 1 where id = p_id returning true into hit;
  else
    update public.shared_kits set opens = opens + 1 where id = p_id returning true into hit;
  end if;
  if hit then
    insert into public.events (name, user_id, surface, props) values ('share.opened', auth.uid(), 'web', jsonb_build_object('kind', p_kind));
  end if;
end;
$$;
revoke all on function public.log_share_open(text, text) from public;
grant execute on function public.log_share_open(text, text) to anon, authenticated;

-- Someone used the ask box on a shared page (or Use this kit) to start their own chat.
create function public.log_share_ask(p_kind text) returns void
language sql security definer set search_path = '' as $$
  insert into public.events (name, user_id, surface, props)
  select 'share.asked', auth.uid(), 'web', jsonb_build_object('kind', p_kind)
  where p_kind in ('answer', 'kit');
$$;
revoke all on function public.log_share_ask(text) from public;
grant execute on function public.log_share_ask(text) to anon, authenticated;

-- How many people opened a link you made. Only the token the link was made with can read it.
create function public.share_opens(p_kind text, p_id text, p_token text) returns integer
language sql stable security definer set search_path = '' as $$
  select opens from public.shared_chats
  where p_kind = 'answer' and id = p_id and delete_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
  union all
  select opens from public.shared_kits
  where p_kind = 'kit' and id = p_id and delete_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
  limit 1;
$$;
revoke all on function public.share_opens(text, text, text) from public;
grant execute on function public.share_opens(text, text, text) to anon, authenticated;

-- A browser sent its first message. Only the short name of where it first came from is kept.
create function public.log_first_message(p_source text) returns void
language sql security definer set search_path = '' as $$
  insert into public.events (name, user_id, surface, props)
  select 'chat.first_message', auth.uid(), 'web', jsonb_build_object('source', lower(left(coalesce(nullif(p_source, ''), 'direct'), 40)))
  where coalesce(p_source, '') ~ '^[A-Za-z0-9._-]{0,40}$';
$$;
revoke all on function public.log_first_message(text) from public;
grant execute on function public.log_first_message(text) to anon, authenticated;

-- For the staff panel: the sharing loop and first messages over the last N days. Admins only.
-- Leaves out the one test link made while checking the live site (its share.created event).
create function public.admin_growth(days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare since timestamptz := now() - make_interval(days => days);
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'first_messages', (select count(*) from public.events where name = 'chat.first_message' and created_at > since),
    'first_by_source', (select coalesce(jsonb_object_agg(s, n), '{}'::jsonb) from (
      select props->>'source' s, count(*) n from public.events
      where name = 'chat.first_message' and created_at > since group by 1) t),
    'shares', (select count(*) from public.events where name = 'share.created' and created_at > since and id <> 921),
    'opens', (select count(*) from public.events where name = 'share.opened' and created_at > since),
    'asks', (select count(*) from public.events where name = 'share.asked' and created_at > since),
    'shares_by_kind', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (
      select coalesce(props->>'kind', 'answer') k, count(*) n from public.events
      where name = 'share.created' and created_at > since and id <> 921 group by 1) t)
  );
end;
$$;
revoke all on function public.admin_growth(integer) from public, anon;
grant execute on function public.admin_growth(integer) to authenticated;
