-- Anonymous website visit counts, so launch posts can be judged by where visitors came from.
-- Stores only the page, the referring site's name or a ?ref= tag, and the day. No cookies, no IP, no user id.
create function public.log_visit(page text, source text) returns void
language sql security definer set search_path = '' as $$
  insert into public.events (name, props, surface)
  select 'site.visit',
         jsonb_build_object('page', left(page, 60), 'source', lower(left(coalesce(nullif(source, ''), 'direct'), 40))),
         'web'
  where page ~ '^/[a-z0-9/_-]{0,59}$'
    and coalesce(source, '') ~ '^[A-Za-z0-9._-]{0,40}$';
$$;
revoke all on function public.log_visit(text, text) from public;
grant execute on function public.log_visit(text, text) to anon, authenticated;

-- For the staff panel: visits per day and per source over the last N days. Admins only.
create function public.admin_visits(days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.events where name = 'site.visit' and created_at > now() - make_interval(days => days)),
    'by_day', (select coalesce(jsonb_object_agg(d, n order by d), '{}'::jsonb) from (
      select to_char(created_at at time zone 'America/Chicago', 'YYYY-MM-DD') d, count(*) n
      from public.events where name = 'site.visit' and created_at > now() - make_interval(days => days) group by 1) t),
    'by_source', (select coalesce(jsonb_object_agg(s, n), '{}'::jsonb) from (
      select props->>'source' s, count(*) n
      from public.events where name = 'site.visit' and created_at > now() - make_interval(days => days) group by 1) t),
    'by_page', (select coalesce(jsonb_object_agg(p, n), '{}'::jsonb) from (
      select props->>'page' p, count(*) n
      from public.events where name = 'site.visit' and created_at > now() - make_interval(days => days) group by 1) t)
  );
end;
$$;
revoke all on function public.admin_visits(integer) from public, anon;
grant execute on function public.admin_visits(integer) to authenticated;
