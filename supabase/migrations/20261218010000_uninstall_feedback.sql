-- Why people uninstalled: a reason from a short list and an optional note, from the goodbye page. No account needed.
create function public.log_feedback(reason text, note text) returns void
language sql security definer set search_path = '' as $$
  insert into public.events (name, props, surface)
  select 'uninstall.feedback', jsonb_build_object('reason', reason, 'note', left(coalesce(note, ''), 1000)), 'desktop'
  where reason in ('slow', 'confusing', 'missing', 'bugs', 'other-app', 'not-needed', 'other');
$$;
revoke all on function public.log_feedback(text, text) from public;
grant execute on function public.log_feedback(text, text) to anon, authenticated;
