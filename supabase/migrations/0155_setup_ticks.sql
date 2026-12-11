-- 0155 R-1000 (fix queue A-63, 12 Dec 2026): "Set up your gym" ticks are kept with the gym, so every phone and computer
-- of the owner shows the same ticks. Design: docs/designs/R-1000.md.
-- NOT APPLIED LIVE. CI only until the owner says yes (a live server change). Additive and re-runnable.
-- Test: supabase/tests/0155_setup_ticks.sql.
--
-- Why: the hand ticks (logo and colours, staff, gym timings, the poster), the online step's "Not now" and "link shared",
-- and "move this list down" lived only in the browser that set them (localStorage forgeai.getStarted.<gymId>). A second
-- device, a cleared browser or the new address showed finished steps undone.
-- WHAT:
--   public.gyms.setup_state jsonb (default '{}'): {ticked: [step names], linkShared, hidden, hiddenAt, pageNotNow,
--     pageNotNowAt}. Step names and yes/no values only: no personal data. Deleted with the gym (it is a gym column).
--   owner_setup_state(p_key)            the key's gym's state (any key of the gym may read; the owner's screen asks).
--   owner_save_setup_state(p_key, p)    OWNER keys only (a desk key: OWNER_ONLY). Merges, never loses:
--       ticked      the union of what is kept and what is sent, only the known hand-tick names (brand staff timings poster)
--       linkShared  only turns on
--       hidden, pageNotNow   each with its own time (ms); the newer one wins; a field sent without a time is ignored
--                   (a fresh browser never chose it, R-1000 G2 A5). A time later than the server's now counts as now,
--                   so a computer whose clock runs ahead cannot beat a later real change (G2 B6).
--     Returns the kept state.
-- Undo: drop function public.owner_save_setup_state(text, jsonb); drop function public.owner_setup_state(text);
--       alter table public.gyms drop column setup_state;

set lock_timeout = '3s';

alter table public.gyms add column if not exists setup_state jsonb not null default '{}'::jsonb;

-- The state in one checked shape (an odd stored value reads as nothing set).
create or replace function public._setup_state_json(p jsonb) returns jsonb
  language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'ticked', coalesce((select jsonb_agg(t order by t) from (
                select distinct t from jsonb_array_elements_text(
                  case when jsonb_typeof(p->'ticked') = 'array' then p->'ticked' else '[]'::jsonb end) t
                 where t in ('brand', 'staff', 'timings', 'poster')) x), '[]'::jsonb),
    'linkShared', coalesce(p->>'linkShared', '') = 'true',
    'hidden', coalesce(p->>'hidden', '') = 'true',
    'hiddenAt', case when jsonb_typeof(p->'hiddenAt') = 'number' then least(greatest((p->>'hiddenAt')::numeric, 0), 9e15)::bigint else 0 end,
    'pageNotNow', coalesce(p->>'pageNotNow', '') = 'true',
    'pageNotNowAt', case when jsonb_typeof(p->'pageNotNowAt') = 'number' then least(greatest((p->>'pageNotNowAt')::numeric, 0), 9e15)::bigint else 0 end)
$$;

create or replace function public.owner_setup_state(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); s jsonb;
begin
  select setup_state into s from public.gyms where gym_id = g;
  return public._setup_state_json(coalesce(s, '{}'::jsonb));
end $$;

create or replace function public.owner_save_setup_state(p_key text, p_state jsonb)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_only_gym(p_key);      -- raises BAD_KEY, or OWNER_ONLY for a desk key
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  inp jsonb := case when jsonb_typeof(p_state) = 'object' then p_state else '{}'::jsonb end;
  sent jsonb := public._setup_state_json(inp);
  kept jsonb;
  out jsonb;
  sent_hidden_at bigint := least(case when jsonb_typeof(inp->'hiddenAt') = 'number' then (sent->>'hiddenAt')::bigint else 0 end, now_ms);
  sent_page_at bigint := least(case when jsonb_typeof(inp->'pageNotNowAt') = 'number' then (sent->>'pageNotNowAt')::bigint else 0 end, now_ms);
begin
  select public._setup_state_json(setup_state) into kept from public.gyms where gym_id = g for update;
  out := jsonb_build_object(
    'ticked', (select coalesce(jsonb_agg(t order by t), '[]'::jsonb) from (
                 select jsonb_array_elements_text(kept->'ticked') t union select jsonb_array_elements_text(sent->'ticked')) x),
    'linkShared', (kept->>'linkShared')::boolean or (sent->>'linkShared')::boolean,
    'hidden', case when sent_hidden_at > 0 and sent_hidden_at > (kept->>'hiddenAt')::bigint
                   then (sent->>'hidden')::boolean else (kept->>'hidden')::boolean end,
    'hiddenAt', greatest((kept->>'hiddenAt')::bigint, sent_hidden_at),
    'pageNotNow', case when sent_page_at > 0 and sent_page_at > (kept->>'pageNotNowAt')::bigint
                       then (sent->>'pageNotNow')::boolean else (kept->>'pageNotNow')::boolean end,
    'pageNotNowAt', greatest((kept->>'pageNotNowAt')::bigint, sent_page_at));
  update public.gyms set setup_state = out where gym_id = g;
  return out;
end $$;

revoke all on function public._setup_state_json(jsonb) from public, anon, authenticated;
revoke all on function public.owner_setup_state(text) from public;
revoke all on function public.owner_save_setup_state(text, jsonb) from public;
grant execute on function public.owner_setup_state(text) to anon, authenticated;
grant execute on function public.owner_save_setup_state(text, jsonb) to anon, authenticated;

notify pgrst, 'reload schema';
