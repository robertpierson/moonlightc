-- Share one question and its answer at a link, with or without an account.
-- Signed out, the link's owner is the browser that made it: it keeps a secret token, and only that token deletes the
-- link. The server keeps a hash of the token, a random id for the browser (for the rate limit) and the text. No IP.
alter table public.shared_chats alter column user_id drop not null;
alter table public.shared_chats add column if not exists browser text check (browser is null or browser ~ '^[A-Za-z0-9_-]{16,40}$');
alter table public.shared_chats add column if not exists delete_hash text;
create index if not exists shared_chats_browser_idx on public.shared_chats (browser, created_at) where browser is not null;
create index if not exists shared_chats_anon_created_idx on public.shared_chats (created_at) where user_id is null;

create function public.share_answer(p_share text, p_title text, p_question text, p_answer text, p_browser text, p_token text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if p_share !~ '^[A-Za-z0-9_-]{16,32}$' or p_browser !~ '^[A-Za-z0-9_-]{16,40}$' or char_length(coalesce(p_token, '')) not between 16 and 100 then
    raise exception 'bad share' using errcode = '22023';
  end if;
  if char_length(coalesce(p_question, '')) > 4000 or char_length(coalesce(p_answer, '')) not between 1 and 40000 then
    raise exception 'too long' using errcode = '22001';
  end if;
  -- At most 20 links an hour from one browser, and 120 a minute signed out across everyone.
  if (select count(*) from public.shared_chats c where c.browser = p_browser and c.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'slow down' using errcode = 'P0001';
  end if;
  if auth.uid() is null and (select count(*) from public.shared_chats c where c.user_id is null and c.created_at > now() - interval '1 minute') >= 120 then
    raise exception 'busy' using errcode = 'P0001';
  end if;
  insert into public.shared_chats (id, user_id, title, messages, browser, delete_hash)
  values (
    p_share,
    auth.uid(),
    left(coalesce(nullif(btrim(p_title), ''), 'Shared answer'), 200),
    case when coalesce(btrim(p_question), '') = '' then jsonb_build_array(jsonb_build_object('role', 'assistant', 'text', p_answer))
         else jsonb_build_array(jsonb_build_object('role', 'user', 'text', p_question), jsonb_build_object('role', 'assistant', 'text', p_answer)) end,
    p_browser,
    encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  );
  insert into public.events (name, user_id, surface) values ('share.created', auth.uid(), 'web');
  return p_share;
end;
$$;
revoke all on function public.share_answer(text, text, text, text, text, text) from public;
grant execute on function public.share_answer(text, text, text, text, text, text) to anon, authenticated;

-- Stop sharing: whoever holds the link's token (the browser that made it) can delete it.
create function public.unshare_answer(p_share text, p_token text) returns boolean
language sql security definer set search_path = '' as $$
  with gone as (
    delete from public.shared_chats c
    where c.id = p_share and c.delete_hash is not null and c.delete_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    returning 1
  )
  select exists (select 1 from gone);
$$;
revoke all on function public.unshare_answer(text, text) from public;
grant execute on function public.unshare_answer(text, text) to anon, authenticated;
