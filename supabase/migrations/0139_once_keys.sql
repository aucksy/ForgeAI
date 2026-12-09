-- NOT APPLIED LIVE. Written 9 Dec 2026 (R-946 slice 1, family D-09). The live apply waits for the owner's yes, with
-- 0135-0138. SQL Editor -> paste this file -> Run. Additive and re-runnable. Test: supabase/tests/0139_once_keys.sql.
--
-- 0139: a retry after a lost answer, or a double tap, never saves twice.
-- WHY: on a slow line the answer to a save can get lost; the person taps Send again and the server saved twice
-- (two replies to a member). Design: docs/designs/R-946.md, "Revised slice after G2".
-- WHAT:
--   public.once_keys        one row per finished write that carried a once-only id ("p_once"): scope (which write),
--                           gym, actor (who wrote: a staff id or 'owner'), key (the id the screen made from the action
--                           and what it sends), state, and a SMALL answer (ids only, never names or message text).
--                           Lookup is scope + gym + actor + key, so one person's id never answers for another.
--                           Kept 2 days (keep_rules 'age' row below; the nightly 0136 job deletes older rows), and
--                           deleted with the gym (foreign key).
--   public._once_begin(scope, key, gym, actor)        null = go ahead and write; a jsonb = the stored answer of the
--                           first try (a retry); raises STILL_SAVING while another try of the same id is running and
--                           under 60 s old. A refusal or an error rolls back the whole call, row included, so only
--                           successes are ever stored. An empty key = no id (an old app): go ahead, store nothing.
--   public._once_done(scope, key, gym, actor, answer) marks the row done with its small answer.
--   public.owner_talk_reply(key, thread, text, once)  the gym's reply to a member, once per id. The 3-argument
--                           function stays as it is for old dashboards; this 4-argument twin has NO default, so
--                           PostgREST never finds two matches. A retry with the same id writes nothing and answers
--                           the thread as it is now ('again': true).
-- Deploy order (design note): D1 0020, then this file, then the Workers, then the apps. A dashboard that meets a server
-- without this file gets "no such function" for the 4-argument call and sends again without the id.
-- Undo: drop function public.owner_talk_reply(text, uuid, text, text); drop function public._once_done(text, text, uuid, text, jsonb);
--       drop function public._once_begin(text, text, uuid, text); delete from public.keep_rules where table_name = 'once_keys';
--       drop table public.once_keys;
set lock_timeout = '3s';

create table if not exists public.once_keys (
  scope   text not null check (scope ~ '^[a-z0-9_]{1,60}$'),
  gym_id  uuid not null references public.gyms(gym_id) on delete cascade,
  actor   text not null check (length(actor) between 1 and 80),
  key     text not null check (key ~ '^[A-Za-z0-9_-]{8,80}$'),
  state   text not null default 'running' check (state in ('running', 'done')),
  answer  jsonb,
  at      timestamptz not null default now(),
  primary key (scope, gym_id, actor, key)
);
create index if not exists once_keys_at on public.once_keys (at);
alter table public.once_keys enable row level security;
revoke all on public.once_keys from public, anon, authenticated;

-- TODO(R-946, owner words): notice_line stays null until he approves the privacy-notice line (design note TODO).
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('once_keys', 'age', 'at', 2, null, null)
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn;

create or replace function public._once_begin(p_scope text, p_key text, p_gym uuid, p_actor text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare k text := nullif(btrim(coalesce(p_key, '')), ''); r public.once_keys; n int;
begin
  if k is null then return null; end if;
  if k !~ '^[A-Za-z0-9_-]{8,80}$' then raise exception 'INVALID'; end if;
  -- A second try of the same id waits here on the key until the first one's call ends (commit or roll back).
  insert into public.once_keys(scope, gym_id, actor, key, state, at)
    values (p_scope, p_gym, p_actor, k, 'running', now())
  on conflict (scope, gym_id, actor, key) do nothing;
  get diagnostics n = row_count;
  if n = 1 then return null; end if;
  select * into r from public.once_keys
   where scope = p_scope and gym_id = p_gym and actor = p_actor and key = k for update;
  if r.state = 'done' then return coalesce(r.answer, '{}'::jsonb); end if;
  if r.at > now() - interval '60 seconds' then raise exception 'STILL_SAVING'; end if;
  -- A 'running' row older than 60 s belongs to a try that never finished: this try takes it over.
  update public.once_keys set at = now()
   where scope = p_scope and gym_id = p_gym and actor = p_actor and key = k;
  return null;
end $$;

create or replace function public._once_done(p_scope text, p_key text, p_gym uuid, p_actor text, p_answer jsonb)
  returns void language plpgsql security definer set search_path = public as $$
declare k text := nullif(btrim(coalesce(p_key, '')), '');
begin
  if k is null then return; end if;
  update public.once_keys set state = 'done', answer = p_answer, at = now()
   where scope = p_scope and gym_id = p_gym and actor = p_actor and key = k;
end $$;

create or replace function public.owner_talk_reply(p_key text, p_thread uuid, p_text text, p_once text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v jsonb := public._talk_viewer(p_key);
  g uuid := (v->>'gym')::uuid;
  who text := coalesce(nullif(v->>'staff', ''), 'owner');
  prev jsonb;
  r jsonb;
  t public.gym_talk_threads;
begin
  prev := public._once_begin('owner_talk_reply', p_once, g, who);
  if prev is not null then
    -- The first try saved: answer the thread as it is now, write nothing.
    select * into t from public.gym_talk_threads where thread_id = (prev->>'thread')::uuid and gym_id = g;
    if t.thread_id is null or not public._talk_visible(v, t) then raise exception 'NOT_FOUND'; end if;
    return jsonb_build_object('ok', true, 'again', true, 'thread', public._talk_gym_row(t));
  end if;
  r := public.owner_talk_reply(p_key, p_thread, p_text);
  perform public._once_done('owner_talk_reply', p_once, g, who, jsonb_build_object('thread', p_thread));
  return r;
end $$;

revoke all on function public._once_begin(text, text, uuid, text) from public, anon, authenticated;
revoke all on function public._once_done(text, text, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.owner_talk_reply(text, uuid, text, text) from public;
grant execute on function public.owner_talk_reply(text, uuid, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
