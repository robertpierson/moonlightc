-- Share a Compare "showdown": one question and two or three models' answers, side by side, at a link.
-- Same rules as share_answer: works signed out, rate limited per browser, the browser keeps a secret to delete it.
create function public.share_showdown(p_share text, p_title text, p_question text, p_answers jsonb, p_browser text, p_token text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  a jsonb;
  msgs jsonb;
begin
  if p_share !~ '^[A-Za-z0-9_-]{16,32}$' or p_browser !~ '^[A-Za-z0-9_-]{16,40}$' or char_length(coalesce(p_token, '')) not between 16 and 100 then
    raise exception 'bad share' using errcode = '22023';
  end if;
  if jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) not between 2 and 3 then
    raise exception 'bad share' using errcode = '22023';
  end if;
  if char_length(coalesce(p_question, '')) not between 1 and 4000 then
    raise exception 'too long' using errcode = '22001';
  end if;
  msgs := jsonb_build_array(jsonb_build_object('role', 'user', 'text', p_question));
  for a in select * from jsonb_array_elements(p_answers) loop
    if jsonb_typeof(a->'text') <> 'string' or char_length(a->>'text') not between 1 and 20000 or char_length(coalesce(a->>'model', '')) > 80 then
      raise exception 'too long' using errcode = '22001';
    end if;
    msgs := msgs || jsonb_build_array(jsonb_build_object('role', 'assistant', 'model', coalesce(nullif(btrim(a->>'model'), ''), 'A model'), 'text', a->>'text'));
  end loop;
  if (select count(*) from public.shared_chats c where c.browser = p_browser and c.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'slow down' using errcode = 'P0001';
  end if;
  if auth.uid() is null and (select count(*) from public.shared_chats c where c.user_id is null and c.created_at > now() - interval '1 minute') >= 120 then
    raise exception 'busy' using errcode = 'P0001';
  end if;
  insert into public.shared_chats (id, user_id, title, messages, browser, delete_hash)
  values (p_share, auth.uid(), left(coalesce(nullif(btrim(p_title), ''), 'Model showdown'), 200), msgs, p_browser, encode(sha256(convert_to(p_token, 'UTF8')), 'hex'));
  insert into public.events (name, user_id, surface, props) values ('share.created', auth.uid(), 'web', jsonb_build_object('kind', 'showdown'));
  return p_share;
end;
$$;
revoke all on function public.share_showdown(text, text, text, jsonb, text, text) from public;
grant execute on function public.share_showdown(text, text, text, jsonb, text, text) to anon, authenticated;
