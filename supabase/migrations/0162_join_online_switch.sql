-- 0162 R-1022 (ADM-2, 12 Dec 2026): the owner's own "Join online" switch. Design: docs/designs/R-1022.md.
-- NOT APPLIED LIVE. CI only until the owner says yes (a live server change). Additive and re-runnable.
-- Test: supabase/tests/0162_join_online_switch.sql.
--
-- WHAT:
--   public.gyms.join_online boolean, default TRUE (today's behaviour: nothing changes until an owner turns it off).
--   _self_join_blocked(g)   the OLD closed rule (no gym, suspended, no addMember feature).
--   _self_join_closed(g)    blocked OR join_online off. Every join path already asks it, so all close at once:
--                           self_join_preview/send (0077), self_join_pay_gym (0081), the free trial (0088/0089),
--                           gym_page_public join_open (0090), member_join_ticket and member_not_on_list.joinOpen (0147).
--   The three QUESTION paths must stay open when joining is off (a visitor can still ask the gym something):
--   gym_page_ask_send (5 args; the 6-arg one of 0140 calls it), page_chat_ask and page_chat_contact (0094/0123).
--   Each live definition is rewritten in place to ask _self_join_blocked instead (no hand copy; raises if the
--   expected text is missing, so a later change to those functions cannot be silently skipped).
--   owner_join_online(p_key)         {joinOnline, canEdit, blocked, hasOnlinePlan}: any key of the gym reads.
--   owner_set_join_online(p_key, b)  OWNER keys only (desk key: OWNER_ONLY; bad key: BAD_KEY) -> {ok, joinOnline}.
-- Undo: drop function public.owner_set_join_online(text, boolean); drop function public.owner_join_online(text);
--       re-run 0077's _self_join_closed; re-run 0094 page_chat_ask, 0123 gym_page_ask_send and page_chat_contact;
--       drop function public._self_join_blocked(public.gyms); alter table public.gyms drop column join_online.

set lock_timeout = '3s';

alter table public.gyms add column if not exists join_online boolean not null default true;

create or replace function public._self_join_blocked(g public.gyms) returns boolean
  language sql stable security definer set search_path = public as $$
  select g.gym_id is null or g.status = 'suspended' or not public.gym_has_feature(g.gym_id, 'addMember')
$$;
revoke all on function public._self_join_blocked(public.gyms) from public, anon, authenticated;

-- The question paths first (while _self_join_closed still means "blocked"), so they never answer CLOSED for the switch.
do $$
declare
  f text;
  def text;
  fns text[] := array[
    'public.gym_page_ask_send(text, text, text, text, boolean)',
    'public.page_chat_ask(text, text, text, bigint, text)',
    'public.page_chat_contact(text, text, text, text, boolean, text, bigint, text)'];
begin
  foreach f in array fns loop
    def := pg_get_functiondef(f::regprocedure);
    if position('_self_join_blocked(g)' in def) > 0 then continue; end if;   -- already moved (a re-run)
    if position('_self_join_closed(g)' in def) = 0 then
      raise exception '0162: % no longer asks _self_join_closed(g); move it by hand', f;
    end if;
    execute replace(def, '_self_join_closed(g)', '_self_join_blocked(g)');
  end loop;
end $$;

create or replace function public._self_join_closed(g public.gyms) returns boolean
  language sql stable security definer set search_path = public as $$
  select public._self_join_blocked(g) or not coalesce(g.join_online, true)
$$;
revoke all on function public._self_join_closed(public.gyms) from public, anon, authenticated;

create or replace function public.owner_join_online(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare gid uuid := public._owner_gym(p_key); g public.gyms; can boolean := true;
begin
  select * into g from public.gyms where gym_id = gid;
  begin
    perform public._owner_only_gym(p_key);
  exception when others then
    can := false;
  end;
  return jsonb_build_object(
    'joinOnline', coalesce(g.join_online, true),
    'canEdit', can,
    'blocked', public._self_join_blocked(g),
    'hasOnlinePlan', coalesce(jsonb_array_length(public._self_join_plans(gid)), 0) > 0);
end $$;

create or replace function public.owner_set_join_online(p_key text, p_on boolean)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare gid uuid := public._owner_only_gym(p_key);     -- raises BAD_KEY, or OWNER_ONLY for a desk key
begin
  if p_on is null then raise exception 'BAD_VALUE'; end if;
  update public.gyms set join_online = p_on where gym_id = gid;
  return jsonb_build_object('ok', true, 'joinOnline', p_on);
end $$;

revoke all on function public.owner_join_online(text) from public;
revoke all on function public.owner_set_join_online(text, boolean) from public;
grant execute on function public.owner_join_online(text) to anon, authenticated;
grant execute on function public.owner_set_join_online(text, boolean) to anon, authenticated;

notify pgrst, 'reload schema';
